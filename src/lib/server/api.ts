import { ApiClient } from 'desiClient';
import { env } from '$env/dynamic/private';

export function createApiClient(token?: string): ApiClient {
	const baseUrl = env.DESI_API_BASE_URL || 'http://localhost:3000';
	return new ApiClient({ baseUrl, token });
}
