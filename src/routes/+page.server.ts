import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

const VALID_STATUSES = ['pending', 'active', 'paused', 'completed', 'failed', 'cancelled'] as const;
type DagStatus = (typeof VALID_STATUSES)[number];

function parseIntParam(value: string | null, fallback: number): number {
	const n = value ? Number.parseInt(value, 10) : NaN;
	return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function parseStatus(value: string | null): DagStatus | undefined {
	if (!value || value === 'all') return undefined;
	return (VALID_STATUSES as readonly string[]).includes(value) ? (value as DagStatus) : undefined;
}

function parseDate(value: string | null): string | undefined {
	if (!value) return undefined;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
	return value;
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
	const createdAfter = parseDate(sp.get('createdAfter'));
	const createdBefore = parseDate(sp.get('createdBefore'));

	const query = { status, createdAfter, createdBefore, limit, offset };

	try {
		const client = createApiClient(token);
		const result = await client.dags.list({
			status,
			createdAfter,
			createdBefore,
			limit,
			offset
		});

		const dags = Array.isArray(result.dags) ? result.dags : [];
		const hasMore = typeof result.hasMore === 'boolean' ? result.hasMore : false;

		return { plans: dags, hasMore, query, error: null };
	} catch (err: unknown) {
		const error = err as { response?: { data?: { message?: string } } };
		return {
			plans: [],
			hasMore: false,
			query,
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

			if (status === 'clarification_required') {
				return {
					status: 'clarification_required',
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
			await client.dags.create({ body });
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

			if (status === 'clarification_required') {
				return {
					status: 'clarification_required',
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
	}
};
