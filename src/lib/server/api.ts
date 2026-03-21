import { ApiClient } from 'desiClient';
import { env } from '$env/dynamic/private';

export const apiBaseUrl = env.DESI_API_BASE_URL || 'http://localhost:3000';

export const tenantSlug = env.DESI_TENANT_SLUG || 'freemium';

export function createApiClient(token?: string, options?: { timeout?: number }): ApiClient {
	return new ApiClient({ baseUrl: apiBaseUrl, token, timeout: options?.timeout });
}
