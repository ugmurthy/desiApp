import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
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
