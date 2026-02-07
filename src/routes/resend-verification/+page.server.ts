import type { Actions } from './$types';
import { fail } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

export const actions: Actions = {
	default: async ({ request }) => {
		const data = await request.formData();
		const email = data.get('email') as string;

		if (!email) {
			return fail(400, { error: 'Email is required.', email });
		}

		try {
			const client = createApiClient();
			await client.auth.resendVerification({
				tenantSlug: 'freemium',
				body: { email }
			});

			return { success: true };
		} catch (err: unknown) {
			const error = err as { response?: { data?: { message?: string } } };
			const message = error.response?.data?.message || 'Failed to resend verification email.';
			return fail(400, { error: message, email });
		}
	}
};
