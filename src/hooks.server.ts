import type { Handle } from '@sveltejs/kit';
import { createApiClient } from '$lib/server/api';

interface CachedUser {
	user: Record<string, unknown>;
	expiresAt: number;
}

const USER_CACHE_TTL_MS = 60_000;
const userCache = new Map<string, CachedUser>();

export const handle: Handle = async ({ event, resolve }) => {
	const token = event.cookies.get('auth_token');

	if (token) {
		const now = Date.now();
		const cached = userCache.get(token);

		if (cached && now < cached.expiresAt) {
			event.locals.user = cached.user;
		} else {
			try {
				const client = createApiClient(token);
				const user = await client.auth.getMe() as Record<string, unknown>;
				userCache.set(token, { user, expiresAt: now + USER_CACHE_TTL_MS });
				event.locals.user = user;
			} catch {
				userCache.delete(token);
				event.locals.user = null;
			}
		}
	} else {
		event.locals.user = null;
	}

	return resolve(event);
};
