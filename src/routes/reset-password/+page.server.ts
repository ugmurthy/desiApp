import type { Actions, PageServerLoad } from './$types';
import { fail } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

export const load: PageServerLoad = async ({ url }) => {
	const token = url.searchParams.get('token') || '';
	return { token };
};

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const token = data.get('token') as string;
		const password = data.get('password') as string;
		const confirmPassword = data.get('confirmPassword') as string;

		if (!token) {
			return fail(400, { error: 'Reset token is missing.' });
		}

		if (!password || !confirmPassword) {
			return fail(400, { error: 'All fields are required.' });
		}

		if (password !== confirmPassword) {
			return fail(400, { error: 'Passwords do not match.' });
		}

		if (password.length < 8) {
			return fail(400, { error: 'Password must be at least 8 characters.' });
		}

		try {
			const client = createApiClient();
			await client.auth.resetPassword({
				body: { token, newPassword: password }
			});

			return { success: true };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			const message = error.response?.data?.message || 'Password reset failed.';
			return fail(400, { error: message });
		}
	}
};
