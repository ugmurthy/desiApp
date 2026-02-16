import type { PageServerLoad, Actions } from './$types';
import { redirect, fail, error } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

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
		const e = err as { response?: { data?: { message?: string } } };
		return {
			agents: [],
			error: e.response?.data?.message || 'Failed to load agents'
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
		if (description) body.description = description;
		if (systemPrompt) body.systemPrompt = systemPrompt;

		try {
			const client = createApiClient(token);
			await client.agents.create({ body });
			return { action: 'create', status: 'success' };
		} catch (err: unknown) {
			const e = err as { response?: { data?: { message?: string } } };
			return fail(500, { error: e.response?.data?.message || 'Failed to create agent' });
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
		if (name) body.name = name;
		if (description !== undefined) body.description = description || '';
		if (systemPrompt !== undefined) body.systemPrompt = systemPrompt || '';

		try {
			const client = createApiClient(token);
			await client.agents.updateById({ id, body });
			return { action: 'update', status: 'success' };
		} catch (err: unknown) {
			const e = err as { response?: { data?: { message?: string } } };
			return fail(500, { error: e.response?.data?.message || 'Failed to update agent' });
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
			const e = err as { response?: { data?: { message?: string } } };
			return fail(500, { error: e.response?.data?.message || 'Failed to delete agent' });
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
			const e = err as { response?: { data?: { message?: string } } };
			return fail(500, { error: e.response?.data?.message || 'Failed to activate agent' });
		}
	}
};
