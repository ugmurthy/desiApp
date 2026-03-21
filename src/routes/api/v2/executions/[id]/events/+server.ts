import type { RequestHandler } from './$types';
import { apiBaseUrl } from '$lib/server/api';

const EXEC_ID_RE = /^exec_[\w-]+$/;
const MAX_DURATION_MS = 120_000;
const MAX_CONNECTIONS_PER_USER = 5;

const activeConnections = new Map<string, number>();

export const GET: RequestHandler = async ({ params, cookies, request }) => {
	const token = cookies.get('auth_token');
	if (!token) {
		return new Response('Unauthorized', { status: 401 });
	}

	if (!EXEC_ID_RE.test(params.id)) {
		return new Response('Invalid execution ID', { status: 400 });
	}

	const current = activeConnections.get(token) ?? 0;
	if (current >= MAX_CONNECTIONS_PER_USER) {
		return new Response('Too Many Requests', { status: 429 });
	}
	activeConnections.set(token, current + 1);

	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), MAX_DURATION_MS);

	const onClientAbort = () => controller.abort();
	request.signal.addEventListener('abort', onClientAbort);

	const cleanup = () => {
		clearTimeout(timeout);
		request.signal.removeEventListener('abort', onClientAbort);
		const count = activeConnections.get(token) ?? 1;
		if (count <= 1) {
			activeConnections.delete(token);
		} else {
			activeConnections.set(token, count - 1);
		}
	};

	const url = `${apiBaseUrl}/api/v2/executions/${encodeURIComponent(params.id)}/events`;

	let upstream: Response;
	try {
		upstream = await fetch(url, {
			headers: {
				'Authorization': `Bearer ${token}`,
				'Accept': 'text/event-stream',
			},
			signal: controller.signal,
		});
	} catch {
		cleanup();
		return new Response('Upstream request failed', { status: 502 });
	}

	if (!upstream.ok || !upstream.body) {
		cleanup();
		return new Response(upstream.statusText, { status: upstream.status });
	}

	const retryPrefix = new TextEncoder().encode('retry: 5000\n\n');

        const stream = new ReadableStream({
                async start(streamController) {
                        streamController.enqueue(retryPrefix);

			const reader = upstream.body!.getReader();
                        try {
                                while (true) {
                                        const { done, value } = await reader.read();
                                        if (done) break;
					streamController.enqueue(value);
                                }
                                streamController.close();
                        } catch {
				// Upstream stream interruptions are often transient. Close gracefully
                                // so the client can retry without showing a false hard error state.
				try {
					streamController.close();
				} catch {
					// No-op: stream may already be closed.
				}
			} finally {
				cleanup();
			}
		},
		cancel() {
			controller.abort();
		},
	});

	return new Response(stream, {
		headers: {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache',
			'Connection': 'keep-alive',
		},
	});
};
