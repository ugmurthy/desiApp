import type { RequestHandler } from './$types';
import { apiBaseUrl } from '$lib/server/api';

export const GET: RequestHandler = async ({ params, cookies }) => {
	const token = cookies.get('auth_token');
	if (!token) {
		return new Response('Unauthorized', { status: 401 });
	}

	const url = `${apiBaseUrl}/api/v2/executions/${params.id}/events`;

	const upstream = await fetch(url, {
		headers: {
			'Authorization': `Bearer ${token}`,
			'Accept': 'text/event-stream',
		},
	});

	if (!upstream.ok || !upstream.body) {
		return new Response(upstream.statusText, { status: upstream.status });
	}

	return new Response(upstream.body, {
		headers: {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache',
			'Connection': 'keep-alive',
		},
	});
};
