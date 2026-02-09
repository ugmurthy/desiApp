import type { Actions } from './$types';
import { fail } from '@sveltejs/kit';
import { createApiClient, tenantSlug } from '$lib/server/api';

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const name = data.get('name') as string;
		const email = data.get('email') as string;
		const password = data.get('password') as string;
		const confirmPassword = data.get('confirmPassword') as string;

		if (!name || !email || !password || !confirmPassword) {
			return fail(400, { error: 'All fields are required.', name, email });
		}

		if (password !== confirmPassword) {
			return fail(400, { error: 'Passwords do not match.', name, email });
		}

		if (password.length < 8) {
			return fail(400, { error: 'Password must be at least 8 characters.', name, email });
		}

		try {
			const client = createApiClient();
			await client.auth.register({
				tenantSlug,
				body: { name, email, password }
			});

			return { success: true };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			const message = error.response?.data?.message || 'Registration failed.';
			return fail(400, { error: message, name, email });
		}
	}
};
