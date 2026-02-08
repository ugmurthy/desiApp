import { ApiClient } from 'desiClient';
import { env } from '$env/dynamic/private';

export const apiBaseUrl = env.DESI_API_BASE_URL || 'http://localhost:3000';

export function createApiClient(token?: string): ApiClient {
	return new ApiClient({ baseUrl: apiBaseUrl, token });
}
