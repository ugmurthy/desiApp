import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

const API_STATUSES = ['pending', 'failed', 'success'] as const;
type ApiDagStatus = (typeof API_STATUSES)[number];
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

	const query = { status, createdAfter: rawCreatedAfter ?? undefined, createdBefore: rawCreatedBefore ?? undefined, limit, offset };

	try {
		const client = createApiClient(token);
		const [result, agentsResult] = await Promise.all([
			client.dags.list({
				status: status as ApiDagStatus | undefined,
				createdAfter,
				createdBefore,
				limit,
				offset
			}),
			client.agents.list({ status: 'active' }).catch(() => ({ agents: [] }))
		]);

		const dags = Array.isArray(result.dags) ? result.dags : [];
		console.log('status', status);
		console.log('dags', dags);

		const hasMore = typeof result.hasMore === 'boolean' ? result.hasMore : false;
		const agents = Array.isArray(agentsResult.agents) ? agentsResult.agents : [];
		const agentNames = agents
			.map((a: { name?: string }) => a.name)
			.filter((n: string | undefined): n is string => !!n);

		return { plans: dags, hasMore, query, agentNames, error: null };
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
		const agentName = formData.get('agentName')?.toString()?.trim() || 'DecomposerV8';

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
			const result = await client.dags.createExecute({ body });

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
		const agentName = formData.get('agentName')?.toString()?.trim() || 'DecomposerV8';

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
	}
};
