import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

function parseDateParam(value: string | null): string | undefined {
	if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
	return value;
}

export const load: PageServerLoad = async ({ cookies, url }) => {
	const token = cookies.get('auth_token');
	if (!token) {
		redirect(303, '/signin');
	}

	const sp = url.searchParams;
	const startDate = parseDateParam(sp.get('startDate'));
	const endDate = parseDateParam(sp.get('endDate'));

	try {
		const client = createApiClient(token);
		const summary = await client.costs.getMySummary({ startDate, endDate });
		return { summary, filters: { startDate: startDate ?? '', endDate: endDate ?? '' }, error: null };
	} catch (err: unknown) {
		const e = err as { response?: { data?: { message?: string } } };
		return {
			summary: null,
			filters: { startDate: startDate ?? '', endDate: endDate ?? '' },
			error: e.response?.data?.message || 'Failed to load cost summary'
		};
	}
};

export const actions: Actions = {
	lookupExecution: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) redirect(303, '/signin');

		const formData = await request.formData();
		const id = formData.get('id')?.toString()?.trim();
		if (!id) return fail(400, { lookupError: 'Execution ID is required', lookupType: 'execution' });

		try {
			const client = createApiClient(token);
			const result = await client.costs.getExecutionsById({ id });
			return { lookupType: 'execution', lookupId: id, lookupResult: result };
		} catch (err: unknown) {
			const e = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				lookupError: e.response?.data?.message || 'Failed to load execution costs',
				lookupType: 'execution'
			});
		}
	},

	lookupDag: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) redirect(303, '/signin');

		const formData = await request.formData();
		const id = formData.get('id')?.toString()?.trim();
		if (!id) return fail(400, { lookupError: 'Plan ID is required', lookupType: 'dag' });

		try {
			const client = createApiClient(token);
			const result = await client.costs.getDagsById({ id });
			return { lookupType: 'dag', lookupId: id, lookupResult: result };
		} catch (err: unknown) {
			const e = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				lookupError: e.response?.data?.message || 'Failed to load plan costs',
				lookupType: 'dag'
			});
		}
	}
};
