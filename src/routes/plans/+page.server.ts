import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';
import { env } from '$env/dynamic/private';
import {
	enrichPlansWithScheduleDetails,
	extractDags,
	extractHasMore
} from '$lib/server/plan-schedule';

const API_STATUSES = ['pending', 'failed', 'success'] as const;
const VALID_STATUSES = [...API_STATUSES, 'success', 'pending', 'failed'] as const;
type DagStatus = (typeof VALID_STATUSES)[number];

function parseIntParam(value: string | null, fallback: number): number {
	const n = value ? Number.parseInt(value, 10) : NaN;
	return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function parseStatus(value: string | null): DagStatus | undefined {
	if (!value || value === 'all') return undefined;
	return (VALID_STATUSES as readonly string[]).includes(value) ? (value as DagStatus) : undefined;
}

function parseDate(value: string | null, endOfDay = false): string | undefined {
	if (!value) return undefined;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
	return endOfDay ? `${value}T23:59:59Z` : `${value}T00:00:00Z`;
}

function getApiErrorMessage(error: unknown, fallback: string): string {
	const data = (error as { response?: { data?: unknown } })?.response?.data;
	if (typeof data === 'string' && data.trim()) return data;
	if (typeof data === 'object' && data !== null) {
		const message = (data as { message?: unknown }).message;
		if (typeof message === 'string' && message.trim()) return message;
	}

	const message = (error as { message?: unknown })?.message;
	return typeof message === 'string' && message.trim() ? message : fallback;
}

function getApiErrorStatus(error: unknown): number {
	const status = (error as { response?: { status?: unknown } })?.response?.status;
	return typeof status === 'number' && status >= 400 && status < 600 ? status : 500;
}

export const load: PageServerLoad = async ({ cookies, url }) => {
	const token = cookies.get('auth_token');

	if (!token) {
		redirect(303, '/signin');
	}

	const sp = url.searchParams;
	const limit = Math.min(Math.max(parseIntParam(sp.get('limit'), 20), 1), 100);
	const offset = parseIntParam(sp.get('offset'), 0);
	const status = parseStatus(sp.get('status'));
	const rawCreatedAfter = sp.get('createdAfter');
	const rawCreatedBefore = sp.get('createdBefore');
	const createdAfter = parseDate(rawCreatedAfter);
	const createdBefore = parseDate(rawCreatedBefore, true);

	const search = sp.get('search')?.trim() || undefined;

	const query = { status, search, createdAfter: rawCreatedAfter ?? undefined, createdBefore: rawCreatedBefore ?? undefined, limit, offset };

	try {
		const client = createApiClient(token);
		const [result, agentsResult] = await Promise.all([
		client.dags.list({
				status: status as unknown as
					| 'pending'
					| 'active'
					| 'paused'
					| 'completed'
					| 'failed'
					| 'cancelled'
					| undefined,
				search,
				createdAfter,
				createdBefore,
				limit,
				offset
			}),
			client.agents.list({ status: 'active' }).catch(() => ({ agents: [] }))
		]);

		const dags = extractDags(result);
		const plans = await enrichPlansWithScheduleDetails(client, dags);
		const hasMore = extractHasMore(result);
                const agents = Array.isArray(agentsResult.agents) ? agentsResult.agents : [];
		const agentNames = agents
                        .map((a: { name?: string }) => a.name)
                        .filter((n: string | undefined): n is string => !!n);

		return { plans, hasMore, query, agentNames, error: null };
	} catch (err: unknown) {
		const error = err as { response?: { data?: { message?: string } } };
		return {
			plans: [],
			hasMore: false,
			query,
			agentNames: [],
			error: error.response?.data?.message || 'Failed to load plans'
		};
	}
};

export const actions: Actions = {
	createExecute: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const goalText = formData.get('goalText')?.toString()?.trim();
		const agentName = formData.get('agentName')?.toString()?.trim() || env.DEFAULT_AGENT_NAME || 'DecomposerV9';

		if (!goalText) {
			return fail(400, { error: 'Goal text is required' });
		}

		const body: Record<string, unknown> = { goalText, agentName };
		const provider = formData.get('provider')?.toString()?.trim();
		const model = formData.get('model')?.toString()?.trim();
		const temperature = formData.get('temperature')?.toString()?.trim();
		const maxTokens = formData.get('maxTokens')?.toString()?.trim();
		const seed = formData.get('seed')?.toString()?.trim();

		if (provider) body.provider = provider;
		if (model) body.model = model;
		if (temperature) body.temperature = Number.parseFloat(temperature);
		if (maxTokens) body.maxTokens = Number.parseInt(maxTokens, 10);
		if (seed) body.seed = Number.parseInt(seed, 10);

		try {
			const client = createApiClient(token);
			const result = await client.dags.createExecute({ body, signal: request.signal });

			const status = (result as { status?: string }).status;

                        if (status === 'pending' || status === 'clarification_needed') {
                                return {
                                        status: 'pending',
                                        dagId: (result as { dagId?: string }).dagId,
                                        clarificationQuery: (result as { clarificationQuery?: string }).clarificationQuery,
                                        executionId: (result as { executionId?: string; id?: string }).executionId ??
                                                (result as { id?: string }).id ??
                                                null
                                };
                        }

			return {
				status: 'success',
				dagId: (result as { dagId?: string }).dagId ?? null,
				executionId: (result as { executionId?: string }).executionId ?? null
			};
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to create plan'
			});
		}
	},

	createPlan: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const goalText = formData.get('goalText')?.toString()?.trim();
		const agentName = formData.get('agentName')?.toString()?.trim() || env.DEFAULT_AGENT_NAME || 'DecomposerV9';

		if (!goalText) {
			return fail(400, { error: 'Goal text is required' });
		}

		const body: Record<string, unknown> = { goalText, agentName };
		const provider = formData.get('provider')?.toString()?.trim();
		const model = formData.get('model')?.toString()?.trim();
		const temperature = formData.get('temperature')?.toString()?.trim();
		const maxTokens = formData.get('maxTokens')?.toString()?.trim();
		const seed = formData.get('seed')?.toString()?.trim();

		if (provider) body.provider = provider;
		if (model) body.model = model;
		if (temperature) body.temperature = Number.parseFloat(temperature);
		if (maxTokens) body.maxTokens = Number.parseInt(maxTokens, 10);
		if (seed) body.seed = Number.parseInt(seed, 10);

		try {
			const client = createApiClient(token);
			const result = await client.dags.create({ body });
			const status = (result as { status?: string }).status;

			if (status === 'pending' || status === 'clarification_needed') {
				return {
					status: 'pending',
					dagId: (result as { dagId?: string }).dagId,
					clarificationQuery: (result as { clarificationQuery?: string }).clarificationQuery
				};
			}

			return { status: 'success' };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to create plan'
			});
		}
	},

	resumeClarification: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const dagId = formData.get('dagId')?.toString()?.trim();
		const userResponse = formData.get('userResponse')?.toString()?.trim();

		if (!dagId || !userResponse) {
			return fail(400, { error: 'DAG ID and response are required' });
		}

		try {
			const client = createApiClient(token);
			const result = await client.dags.resumeClarification({
				id: dagId,
				body: { userResponse }
			});

			const status = (result as { status?: string }).status;

			if (status === 'pending' || status === 'clarification_needed') {
				return {
					status: 'pending',
					dagId,
					clarificationQuery: (result as { clarificationQuery?: string }).clarificationQuery
				};
			}

			return { status: 'success' };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to submit clarification'
			});
		}
	},

        loadClarification: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin');
                }

		const formData = await request.formData();
		const dagId = formData.get('dagId')?.toString()?.trim();

		if (!dagId) {
			return fail(400, { error: 'DAG ID is required' });
		}

		try {
			const client = createApiClient(token);
			const dagRow = await client.dags.getById({ id: dagId });
			const status = dagRow.status ?? 'clarification_needed';
			const metadata = (dagRow as { metadata?: Record<string, unknown> }).metadata ?? {};
			const result = (metadata as { result?: { clarification_query?: string; clarificationQuery?: string } })
				.result;
			const clarificationQuery = result?.clarification_query ?? result?.clarificationQuery ?? null;
			const goalText = (metadata as { goalText?: string; goal?: { text?: string } }).goalText ??
				(metadata as { goal?: { text?: string } }).goal?.text ??
				null;

			return {
				mode: 'loadClarification',
				status,
				dagId,
				clarificationQuery,
				goalText
			};
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
                        return fail(500, {
                                error: error.response?.data?.message || 'Failed to load clarification'
                        });
                }
        },

        loadPlan: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin');
                }

                const formData = await request.formData();
                const planId = formData.get('planId')?.toString()?.trim();

                if (!planId) {
                        return fail(400, { error: 'Plan ID is required' });
                }

                try {
                        const client = createApiClient(token);
                        const dagRow = await client.dags.getById({ id: planId });
                        const metadata = (dagRow as { metadata?: Record<string, unknown> }).metadata ?? {};
                        const goalText = (metadata as { goalText?: string; goal?: { text?: string } }).goalText ??
                                (metadata as { goal?: { text?: string } }).goal?.text ??
                                '';
                        const planningAttempts = (metadata as { planningAttempts?: Array<{ generationStats?: { model?: string; provider?: string } }> })
                                .planningAttempts ?? [];
                        const firstAttempt = planningAttempts[0]?.generationStats ?? {};
                        const planModel = firstAttempt.model ?? '';
                        const planProvider = firstAttempt.provider ?? 'openrouter';
                        const dagTitle = (dagRow as { dagTitle?: string }).dagTitle ?? '';
                        const cronSchedule = (dagRow as { cronSchedule?: string | null }).cronSchedule ?? '';
                        const timezone = (dagRow as { timezone?: string | null }).timezone ?? '';
                        const scheduleActive =
                                (dagRow as { scheduleActive?: boolean }).scheduleActive ??
                                Boolean(cronSchedule);

                        return {
                                mode: 'loadPlan',
                                plan: {
                                        id: planId,
                                        dagTitle,
                                        goalText,
                                        cronSchedule,
                                        timezone,
                                        scheduleActive,
                                        model: planModel,
                                        provider: planProvider
                                }
                        };
                } catch (err: unknown) {
                        const error = err as { response?: { data?: { message?: string } } };
                        return fail(500, {
                                error: error.response?.data?.message || 'Failed to load plan details'
                        });
                }
        },

        updatePlan: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin');
                }

                const formData = await request.formData();
                const dagTitle = formData.get('dagTitle')?.toString()?.trim();
                const goalText = formData.get('goalText')?.toString()?.trim();
                const cronSchedule = formData.get('cronSchedule')?.toString()?.trim() ?? '';
                const timezone = formData.get('timezone')?.toString()?.trim() ?? '';
                const updateMode = formData.get('updateMode')?.toString() ?? 'save';
                const agentName = formData.get('agentName')?.toString()?.trim() || env.DEFAULT_AGENT_NAME || 'DecomposerV9';

                if (!dagTitle) {
                        return fail(400, { error: 'Plan title is required' });
                }
                if (!goalText) {
                        return fail(400, { error: 'Goal text is required' });
                }

                const body: Record<string, unknown> = {
                        dagTitle,
                        goalText,
                        agentName,
                        scheduleActive: Boolean(cronSchedule)
                };
                if (cronSchedule) {
                        body.cronSchedule = cronSchedule;
                } else {
                        body.cronSchedule = null;
                }
                if (timezone) {
                        body.timezone = timezone;
                } else if (!cronSchedule) {
                        body.timezone = null;
                }

                const provider = formData.get('provider')?.toString()?.trim();
                const model = formData.get('model')?.toString()?.trim();
                if (provider) body.provider = provider;
                if (model) body.model = model;

                try {
                        const client = createApiClient(token);

                        if (updateMode === 'execute') {
                                const result = await client.dags.createExecute({ body, signal: request.signal });
                                const status = (result as { status?: string }).status;
                                const executionId =
                                        (result as { executionId?: string }).executionId ??
                                        (result as { id?: string }).id ??
                                        null;

                                if (status === 'pending' || status === 'clarification_needed') {
                                        return {
                                                action: 'updatePlan',
                                                status: 'pending',
                                                dagId: (result as { dagId?: string }).dagId,
                                                clarificationQuery: (result as { clarificationQuery?: string }).clarificationQuery,
                                                executionId
                                        };
                                }

                                return { action: 'updatePlan', status: 'executed', executionId };
                        }

                        const result = await client.dags.create({ body });
                        const status = (result as { status?: string }).status;

                        if (status === 'pending' || status === 'clarification_needed') {
                                return {
                                        action: 'updatePlan',
                                        status: 'pending',
                                        dagId: (result as { dagId?: string }).dagId,
                                        clarificationQuery: (result as { clarificationQuery?: string }).clarificationQuery
                                };
                        }

                        return { action: 'updatePlan', status: 'saved' };
                } catch (err: unknown) {
                        const error = err as { response?: { data?: { message?: string } } };
                        return fail(500, {
                                error: error.response?.data?.message || 'Failed to save plan'
                        });
                }
        },

        execute: async ({ cookies, request }) => {
        	const token = cookies.get('auth_token');
        	if (!token) {
        		redirect(303, '/signin');
        	}

        	const formData = await request.formData();
        	const planId = formData.get('planId')?.toString()?.trim();
        	if (!planId) {
        		return fail(400, { error: 'Plan ID is required' });
        	}

        	try {
        		const client = createApiClient(token);
        		const result = await client.dags.execute({ id: planId, body: {} });
        		const executionId = (result as { executionId?: string }).executionId ?? (result as { id?: string }).id;
        		return { action: 'execute', status: 'executed', executionId };
        	} catch (err: unknown) {
        		const error = err as { response?: { data?: { message?: string } } };
        		return fail(500, {
        			error: error.response?.data?.message || 'Failed to execute plan'
        		});
        	}
        },

        deletePlan: async ({ cookies, request }) => {
                const token = cookies.get('auth_token');
                if (!token) {
                        redirect(303, '/signin');
                }

                const formData = await request.formData();
                const planId = formData.get('planId')?.toString()?.trim();
                if (!planId) {
                        return fail(400, { error: 'Plan ID is required' });
                }

                try {
                        const client = createApiClient(token);
                        await client.dags.deleteById({ id: planId });
                        return { action: 'deletePlan', status: 'deleted', planId };
                } catch (err: unknown) {
                        const error = err as { response?: { data?: { message?: string } } };
                        return fail(500, {
                                error: error.response?.data?.message || 'Failed to delete plan'
                        });
                }
        }
};
