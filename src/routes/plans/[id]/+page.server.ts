import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createApiClient, apiBaseUrl } from '$lib/server/api';

export const load: PageServerLoad = async ({ cookies, params }) => {
	const token = cookies.get('auth_token');
	if (!token) {
		redirect(303, '/signin');
	}

	try {
		const client = createApiClient(token);
		const [result, dagDetails] = await Promise.all([
			client.dags.executionbyDagId({ id: params.id }),
			client.dags.getById({ id: params.id })
		]);
		return {
			plan: {
				dagId: (result.dagId as string) ?? params.id,
				dagTitle: (result.dagTitle as string) ?? 'Untitled Plan',
				dagStatus: (result.dagStatus as string) ?? 'unknown',
				executions: Array.isArray(result.executions) ? result.executions : []
			},
			dagDetails,
			error: null,
			apiBaseUrl,
			authToken: token
		};
	} catch (err: unknown) {
		const error = err as { response?: { data?: { message?: string } } };
		return {
			plan: null,
			dagDetails: null,
			error: error.response?.data?.message || 'Failed to load plan details',
			apiBaseUrl,
			authToken: token
		};
	}
};

export const actions: Actions = {
	execute: async ({ cookies, params, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const body: Record<string, unknown> = {};
		const provider = formData.get('provider')?.toString()?.trim();
		const model = formData.get('model')?.toString()?.trim();
		if (provider) body.provider = provider;
		if (model) body.model = model;

		try {
			const client = createApiClient(token);
			const result = await client.dags.execute({
				id: params.id,
				body: Object.keys(body).length > 0 ? body : undefined
			});
			const executionId = (result as { executionId?: string }).executionId ?? (result as { id?: string }).id;
			return { status: 'executed', executionId };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to execute plan'
			});
		}
	},

	delete: async ({ cookies, params }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		try {
			const client = createApiClient(token);
			await client.dags.deleteById({ id: params.id });
			return { status: 'deleted' };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to delete plan'
			});
		}
	}
};
