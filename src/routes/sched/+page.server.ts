import type { PageServerLoad, Actions } from './$types';
import { redirect, fail } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';
import { loadScheduledPlans } from '$lib/server/plan-schedule';

export const load: PageServerLoad = async ({ cookies }) => {
	const token = cookies.get('auth_token');

	if (!token) {
		redirect(303, '/signin');
	}

	try {
		const client = createApiClient(token);
		const scheduledPlans = await loadScheduledPlans(client);
		return { scheduledPlans, error: null };
	} catch {
		return { scheduledPlans: [], error: 'Failed to load scheduled plans' };
	}
};

export const actions: Actions = {
	toggleScheduledPlanStatus: async ({ cookies, request }) => {
		const token = cookies.get('auth_token');
		if (!token) {
			redirect(303, '/signin');
		}

		const formData = await request.formData();
		const planId = formData.get('planId')?.toString()?.trim();
		const scheduleAction = formData.get('scheduleAction')?.toString()?.trim();

		if (!planId) {
			return fail(400, { error: 'Plan ID is required' });
		}

		if (scheduleAction !== 'activate' && scheduleAction !== 'deactivate') {
			return fail(400, { error: 'Schedule action is required' });
		}

		try {
			const client = createApiClient(token);
			const result = await client.dags.activateScheduled({
				body: {
					dagId: planId,
					action: scheduleAction
				},
				signal: request.signal
			});

			const scheduleActive =
				(result as { scheduleActive?: boolean }).scheduleActive ?? scheduleAction === 'activate';

			return {
				action: 'toggleScheduledPlanStatus',
				status: scheduleActive ? 'scheduled' : 'paused',
				planId
			};
		} catch (err: unknown) {
			const status = (err as { response?: { status?: unknown } })?.response?.status;
			const statusCode = typeof status === 'number' && status >= 400 && status < 600 ? status : 500;
			const data = (err as { response?: { data?: unknown } })?.response?.data;
			let message = 'Failed to update scheduled plan status';
			if (typeof data === 'string' && data.trim()) message = data;
			else if (typeof data === 'object' && data !== null) {
				const msg = (data as { message?: unknown }).message;
				if (typeof msg === 'string' && msg.trim()) message = msg;
			} else {
				const msg = (err as { message?: unknown })?.message;
				if (typeof msg === 'string' && msg.trim()) message = msg;
			}
			return fail(statusCode, { error: message });
		}
	}
};
