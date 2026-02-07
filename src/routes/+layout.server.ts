import type { LayoutServerLoad } from './$types';
import { createApiClient } from '$lib/server/api';

export const load: LayoutServerLoad = async ({ cookies }) => {
	const token = cookies.get('auth_token');

	if (!token) {
		return { user: null };
	}

	try {
		const client = createApiClient(token);
		const user = await client.auth.getMe();
		return { user };
	} catch {
		return { user: null };
	}
};
