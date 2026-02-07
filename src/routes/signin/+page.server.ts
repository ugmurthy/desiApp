import type { Actions } from './$types';
import { fail, isRedirect, redirect } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		const data = await request.formData();
		const email = data.get('email') as string;
		const password = data.get('password') as string;

		if (!email || !password) {
			return fail(400, { error: 'All fields are required.', email });
		}

		try {
			const client = createApiClient();
			const result = await client.auth.login({
				tenantSlug: 'freemium',
				body: { email, password }
			});

			const { token } = result as { token: string };

			cookies.set('auth_token', token, {
				httpOnly: true,
				secure: true,
				sameSite: 'lax',
				path: '/',
				maxAge: 604800
			});

			const redirectTo = url.searchParams.get('redirectTo') || '/';
			redirect(303, redirectTo);
		} catch (err: unknown) {
			if (isRedirect(err)) throw err;
			const error = err as { response?: { data?: { message?: string } } };
			const message = error.response?.data?.message || 'Sign in failed.';
			return fail(400, { error: message, email });
		}
	}
};
