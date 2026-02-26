import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

interface ExecutionSummary {
	id: string;
	status?: string;
}

export const load: PageServerLoad = async ({ cookies, params }) => {
	const token = cookies.get('auth_token');
	if (!token) {
		redirect(303, '/signin');
	}

	try {
		const client = createApiClient(token);
		const result = await client.dags.executionbyDagId({ id: params.id });
		const rawExecutions = ((result as { executions?: unknown[] }).executions ?? []) as ExecutionSummary[];

		const enriched = await Promise.allSettled(
			rawExecutions.map(async (exec) => {
				if (!exec.id) return exec;
				const details = await client.executions.getById({ id: exec.id });
				//console.log('[DEBUG] raw execution details:', JSON.stringify(details, null, 2));
				return { ...exec, ...details };
			})
		);

		const executions = enriched
			.map((r, i) => r.status === 'fulfilled' ? r.value : rawExecutions[i])
			.filter((exec) => exec.id);

		const dagTitle = (result as { dagTitle?: string }).dagTitle ?? 'Run Details';

		return {
			runId: params.id,
			dagTitle,
			executions,
			error: null
		};
	} catch (err: unknown) {
		const error = err as { response?: { data?: { message?: string } } };
		return {
			runId: params.id,
			dagTitle: 'Run Details',
			executions: null,
			error: error.response?.data?.message || 'Failed to load run executions'
		};
	}
};

export const actions: Actions = {
	viewResult: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const executionId = formData.get('executionId')?.toString();
		if (!executionId) {
			return fail(400, { error: 'Missing execution ID', executionAction: 'viewResult' as const });
		}

		try {
			const client = createApiClient(token);
			const details = await client.executions.getById({ id: executionId });
			return { executionAction: 'viewResult' as const, executionId, payload: details };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to load execution result',
				executionAction: 'viewResult' as const
			});
		}
	},

	viewSubSteps: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const executionId = formData.get('executionId')?.toString();
		if (!executionId) {
			return fail(400, { error: 'Missing execution ID', executionAction: 'viewSubSteps' as const });
		}

		try {
			const client = createApiClient(token);
			const payload = await client.executions.getSubSteps({ id: executionId });
			return { executionAction: 'viewSubSteps' as const, executionId, payload };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to load execution sub-steps',
				executionAction: 'viewSubSteps' as const
			});
		}
	},

	viewFiles: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const executionId = formData.get('executionId')?.toString();
		if (!executionId) {
			return fail(400, { error: 'Missing execution ID', executionAction: 'viewFiles' as const });
		}

		try {
			const client = createApiClient(token);
			const payload = await client.executions.getSubSteps({ id: executionId }) as { subSteps?: unknown[]; sub_steps?: unknown[] };
			const rawSteps = (payload.subSteps ?? payload.sub_steps ?? []) as Record<string, unknown>[];
			const filePaths = rawSteps
				.filter((s) => s.toolOrPromptName === 'writeFile' || s.toolOrPromptName === 'readFile')
				.map((s) => (s.toolOrPromptParams as Record<string, unknown>)?.path as string)
				.filter(Boolean);

			const uniquePaths = [...new Set(filePaths)];

			if (uniquePaths.length === 0) {
				return { executionAction: 'viewFiles' as const, executionId, artifacts: [] };
			}

			const artifacts = await Promise.allSettled(
				uniquePaths.map(async (path) => {
					const result = await client.artifacts({ path });
					return { path, content: (result as { artifact?: { content?: string } }).artifact?.content ?? null };
				})
			);

			const resolved = artifacts.map((r, i) =>
				r.status === 'fulfilled' ? r.value : { path: uniquePaths[i], content: null }
			);

			return { executionAction: 'viewFiles' as const, executionId, artifacts: resolved };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to load execution files',
				executionAction: 'viewFiles' as const
			});
		}
	},

	executionDelete: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const executionId = formData.get('executionId')?.toString();
		if (!executionId) {
			return fail(400, { error: 'Missing execution ID', executionAction: 'delete' as const });
		}

		try {
			const client = createApiClient(token);
			await client.executions.deleteById({ id: executionId });
			return { executionAction: 'delete' as const, executionId };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			return fail(500, {
				error: error.response?.data?.message || 'Failed to delete execution',
				executionAction: 'delete' as const
			});
		}
	}
};
