import { json, redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { createApiClient } from '$lib/server/api';
import {
        enrichPlansWithScheduleDetails,
        extractDags,
        extractHasMore
} from '$lib/server/plan-schedule';

const VALID_STATUSES = ['pending', 'failed', 'success'] as const;

function parseIntParam(value: string | null, fallback: number): number {
	const n = value ? Number.parseInt(value, 10) : NaN;
	return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function parseDate(value: string | null, endOfDay = false): string | undefined {
	if (!value) return undefined;
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
	return endOfDay ? `${value}T23:59:59Z` : `${value}T00:00:00Z`;
}

export const GET: RequestHandler = async ({ cookies, url }) => {
	const token = cookies.get('auth_token');
	if (!token) {
		redirect(303, '/signin');
	}

	const sp = url.searchParams;
	const limit = Math.min(Math.max(parseIntParam(sp.get('limit'), 20), 1), 100);
	const offset = parseIntParam(sp.get('offset'), 0);

	const rawStatus = sp.get('status');
	const status = rawStatus && (VALID_STATUSES as readonly string[]).includes(rawStatus)
		? rawStatus
		: undefined;

	const createdAfter = parseDate(sp.get('createdAfter'));
	const createdBefore = parseDate(sp.get('createdBefore'), true);
	const search = sp.get('search')?.trim() || undefined;

	try {
		const client = createApiClient(token);
		const result = await client.dags.list({
			status: status as 'pending' | 'failed' | undefined,
			search,
			createdAfter,
			createdBefore,
			limit,
			offset
		});

		const dags = extractDags(result);
		const plans = await enrichPlansWithScheduleDetails(client, dags);
                const hasMore = extractHasMore(result);

                return json({ plans, hasMore });
	} catch (err: unknown) {
		const error = err as { response?: { data?: { message?: string } } };
		return json(
			{ plans: [], hasMore: false, error: error.response?.data?.message || 'Failed to load plans' },
			{ status: 500 }
		);
	}
};
