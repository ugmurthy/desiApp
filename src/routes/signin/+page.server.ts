import type { Actions } from './$types';
import { dev } from '$app/environment';
import { fail, isRedirect, redirect } from '@sveltejs/kit';
import { createApiClient, tenantSlug, apiBaseUrl } from '$lib/server/api';

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		const data = await request.formData();
		const email = data.get('email') as string;
		const password = data.get('password') as string;

		if (!email || !password) {
			return fail(400, { error: 'All fields are required.', email });
		}

		console.log('[signin] DESI_API_BASE_URL:', apiBaseUrl);
		console.log('[signin] DESI_TENANT_SLUG:', tenantSlug);

		try {
			const client = createApiClient();
			const result = await client.auth.login({
				tenantSlug,
				body: { email, password }
			});

			const { token } = result as { token: string };

			cookies.set('auth_token', token, {
				httpOnly: true,
				secure: !dev,
				sameSite: 'lax',
				path: '/',
				maxAge: 604800
			});

			const rawRedirect = url.searchParams.get('redirectTo') || '/';
			const redirectTo = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/';
			redirect(303, redirectTo);
		} catch (err: unknown) {
			if (isRedirect(err)) throw err;
			console.error('[signin] Login error:', err);
			const error = err as { response?: { data?: { message?: string } }; code?: string };
			let message = error.response?.data?.message;
			if (!message) {
				if (error.code === 'ECONNRESET' || error.code === 'ECONNREFUSED') {
					message = 'Unable to reach the server. Please try again later.';
				} else if (error.code === 'ETIMEDOUT' || error.code === 'ENOTFOUND') {
					message = 'Server is unreachable. Please check your connection.';
				} else {
					message = 'Sign in failed. Please try again.';
				}
			}
			return fail(400, { error: message, email });
		}
	}
};
