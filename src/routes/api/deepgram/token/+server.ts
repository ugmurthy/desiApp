import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async () => {
	const DEEPGRAM_API_KEY = env.DEEPGRAM_API_KEY;
	if (!DEEPGRAM_API_KEY) {
		return json({ error: 'Deepgram API key not configured' }, { status: 500 });
	}

	const response = await fetch('https://api.deepgram.com/v1/auth/grant', {
		method: 'POST',
		headers: {
			'Authorization': `Token ${DEEPGRAM_API_KEY}`,
			'Content-Type': 'application/json'
		},
		body: JSON.stringify({ ttl_seconds: 60 })
	});

	if (!response.ok) {
		const text = await response.text();
		console.error('Deepgram token grant failed:', response.status, text);
		return json({ error: 'Failed to obtain Deepgram token' }, { status: 502 });
	}

	const data = await response.json();
	return json({ token: data.access_token });
};
