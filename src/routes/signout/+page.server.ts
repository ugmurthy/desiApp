import type { Actions } from './$types';
import { dev } from '$app/environment';
import { redirect } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

export const actions: Actions = {
	default: async ({ cookies }) => {
		const token = cookies.get('auth_token');

		if (token) {
			try {
				const client = createApiClient(token);
				await client.auth.logout();
			} catch {
				// Ignore logout errors — clear cookie regardless
			}
		}

		cookies.set('auth_token', '', {
			httpOnly: true,
			secure: !dev,
			sameSite: 'lax',
			path: '/',
			maxAge: 0
		});

		redirect(303, '/plans');
	}
};
