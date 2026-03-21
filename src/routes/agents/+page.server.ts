import type { PageServerLoad, Actions } from './$types';
import { redirect, fail, error } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

function extractErrorMessage(err: unknown, fallback: string): string {
	const e = err as { response?: { data?: unknown } };
	const data = e.response?.data;
	if (typeof data === 'string') return data;
	if (Array.isArray(data)) return data.find((item) => typeof item === 'string') || fallback;
	if (data && typeof data === 'object' && 'message' in data) return String((data as { message: unknown }).message);
	return fallback;
}

export const load: PageServerLoad = async ({ cookies, locals }) => {
	const token = cookies.get('auth_token');
	if (!token) {
		redirect(303, '/signin');
	}

	const user = locals.user as { role?: string } | null;
	if (!user || user.role !== 'admin') {
		error(403, 'Access denied');
	}

	try {
		const client = createApiClient(token);
		const result = await client.agents.list({});
		const agents = Array.isArray(result.agents) ? result.agents : [];
		return { agents, error: null };
	} catch (err: unknown) {
		return {
			agents: [],
			error: extractErrorMessage(err, 'Failed to load agents')
		};
	}
};

export const actions: Actions = {
	create: async ({ cookies, locals, request }) => {
		const token = cookies.get('auth_token');
		if (!token) redirect(303, '/signin');
		const user = locals.user as { role?: string } | null;
		if (!user || user.role !== 'admin') return fail(403, { error: 'Access denied' });

		const formData = await request.formData();
		const name = formData.get('name')?.toString()?.trim();
		if (!name) return fail(400, { error: 'Agent name is required' });

		const body: Record<string, unknown> = { name };
		const description = formData.get('description')?.toString()?.trim();
		const systemPrompt = formData.get('systemPrompt')?.toString()?.trim();
		const model = formData.get('model')?.toString()?.trim();
		const provider = formData.get('provider')?.toString()?.trim();
		if (description) body.description = description;
		if (systemPrompt) body.systemPrompt = systemPrompt;
		if (model) body.model = model;
		if (provider) body.provider = provider;

		try {
			const client = createApiClient(token);
			await client.agents.create({ body });
			return { action: 'create', status: 'success' };
		} catch (err: unknown) {
			return fail(500, { error: extractErrorMessage(err, 'Failed to create agent') });
		}
	},

	update: async ({ cookies, locals, request }) => {
		const token = cookies.get('auth_token');
		if (!token) redirect(303, '/signin');
		const user = locals.user as { role?: string } | null;
		if (!user || user.role !== 'admin') return fail(403, { error: 'Access denied' });

		const formData = await request.formData();
		const id = formData.get('id')?.toString()?.trim();
		if (!id) return fail(400, { error: 'Agent ID is required' });

		const body: Record<string, unknown> = {};
		const name = formData.get('name')?.toString()?.trim();
		const description = formData.get('description')?.toString()?.trim();
		const systemPrompt = formData.get('systemPrompt')?.toString()?.trim();
		const model = formData.get('model')?.toString()?.trim();
		const provider = formData.get('provider')?.toString()?.trim();
		if (name) body.name = name;
		if (description) body.description = description;
		if (systemPrompt) body.systemPrompt = systemPrompt;
		if (model) body.model = model;
		if (provider) body.provider = provider;

		try {
			const client = createApiClient(token);
			await client.agents.updateById({ id, body });
			return { action: 'update', status: 'success' };
		} catch (err: unknown) {
			return fail(500, { error: extractErrorMessage(err, 'Failed to update agent') });
		}
	},

	delete: async ({ cookies, locals, request }) => {
		const token = cookies.get('auth_token');
		if (!token) redirect(303, '/signin');
		const user = locals.user as { role?: string } | null;
		if (!user || user.role !== 'admin') return fail(403, { error: 'Access denied' });

		const formData = await request.formData();
		const id = formData.get('id')?.toString()?.trim();
		if (!id) return fail(400, { error: 'Agent ID is required' });

		try {
			const client = createApiClient(token);
			await client.agents.deleteById({ id });
			return { action: 'delete', status: 'success' };
		} catch (err: unknown) {
			return fail(500, { error: extractErrorMessage(err, 'Failed to delete agent') });
		}
	},

	activate: async ({ cookies, locals, request }) => {
		const token = cookies.get('auth_token');
		if (!token) redirect(303, '/signin');
		const user = locals.user as { role?: string } | null;
		if (!user || user.role !== 'admin') return fail(403, { error: 'Access denied' });

		const formData = await request.formData();
		const id = formData.get('id')?.toString()?.trim();
		if (!id) return fail(400, { error: 'Agent ID is required' });

		try {
			const client = createApiClient(token);
			await client.agents.activate({ id });
			return { action: 'activate', status: 'success' };
		} catch (err: unknown) {
			return fail(500, { error: extractErrorMessage(err, 'Failed to activate agent') });
		}
	},

	deactivate: async ({ cookies, locals, request }) => {
		const token = cookies.get('auth_token');
		if (!token) redirect(303, '/signin');
		const user = locals.user as { role?: string } | null;
		if (!user || user.role !== 'admin') return fail(403, { error: 'Access denied' });

		const formData = await request.formData();
		const id = formData.get('id')?.toString()?.trim();
		if (!id) return fail(400, { error: 'Agent ID is required' });

		try {
			const client = createApiClient(token);
			await client.agents.updateById({ id, body: { isActive: false } });
			return { action: 'deactivate', status: 'success' };
		} catch (err: unknown) {
			return fail(500, { error: extractErrorMessage(err, 'Failed to deactivate agent') });
		}
	}
};
