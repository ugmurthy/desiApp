import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

export const load: PageServerLoad = async ({ cookies, params }) => {
	const token = cookies.get('auth_token');
	if (!token) {
		redirect(303, '/signin');
	}

	try {
		const client = createApiClient(token);
		const result = await client.dags.executionbyDagId({ id: params.id });
		return {
			plan: {
				dagId: (result.dagId as string) ?? params.id,
				dagTitle: (result.dagTitle as string) ?? 'Untitled Plan',
				dagStatus: (result.dagStatus as string) ?? 'unknown',
				executions: Array.isArray(result.executions) ? result.executions : []
			},
			error: null
		};
	} catch (err: unknown) {
		const error = err as { response?: { data?: { message?: string } } };
		return {
			plan: null,
			error: error.response?.data?.message || 'Failed to load plan details'
		};
	}
};
