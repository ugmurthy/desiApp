import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

export const load: PageServerLoad = async ({ cookies }) => {
	const token = cookies.get('auth_token');

	if (!token) {
		redirect(303, '/signin?redirectTo=/profile');
	}

	try {
		const client = createApiClient(token);
		const user = await client.auth.getMe();
		return { user };
	} catch {
		redirect(303, '/signin?redirectTo=/profile');
	}
};
