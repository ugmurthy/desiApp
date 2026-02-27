/**
 * Deepgram WebSocket client for browser-side live transcription.
 * Uses temporary tokens obtained from /api/deepgram/token.
 */

export interface DeepgramOptions {
	language: string;
	onTranscript: (text: string, isFinal: boolean) => void;
	onError?: (error: string) => void;
	onOpen?: () => void;
	onClose?: () => void;
}

export interface DeepgramSession {
	stop: () => void;
}

const DEEPGRAM_LANG_MAP: Record<string, string> = {
	'en-US': 'en-US',
	'fr-FR': 'fr',
	'de-DE': 'de',
	'hi-IN': 'hi',
	'kn-IN': 'kn'
};

async function getToken(): Promise<string> {
	const res = await fetch('/api/deepgram/token', { method: 'POST' });
	if (!res.ok) {
		const data = await res.json().catch(() => ({}));
		throw new Error(data.error || 'Failed to get Deepgram token');
	}
	const data = await res.json();
	return data.token;
}

export async function startDeepgramSession(options: DeepgramOptions): Promise<DeepgramSession> {
	const { language, onTranscript, onError, onOpen, onClose } = options;

	const token = await getToken();

	const dgLang = DEEPGRAM_LANG_MAP[language] || 'en-US';
	const params = new URLSearchParams({
		model: 'nova-3',
		language: dgLang,
		smart_format: 'true',
		interim_results: 'true',
		punctuate: 'true',
		encoding: 'linear16',
		sample_rate: '16000',
		channels: '1'
	});

	const wsUrl = `wss://api.deepgram.com/v1/listen?${params.toString()}`;
	const socket = new WebSocket(wsUrl, ['bearer', token]);

	let mediaRecorder: MediaRecorder | null = null;
	let stream: MediaStream | null = null;
	let audioContext: AudioContext | null = null;
	let sourceNode: MediaStreamAudioSourceNode | null = null;
	let processorNode: ScriptProcessorNode | null = null;
	let stopped = false;

	socket.onopen = async () => {
		onOpen?.();

		try {
			stream = await navigator.mediaDevices.getUserMedia({ audio: true });

			audioContext = new AudioContext({ sampleRate: 16000 });
			sourceNode = audioContext.createMediaStreamSource(stream);
			processorNode = audioContext.createScriptProcessor(4096, 1, 1);

			processorNode.onaudioprocess = (e) => {
				if (stopped || socket.readyState !== WebSocket.OPEN) return;
				const float32 = e.inputBuffer.getChannelData(0);
				const int16 = new Int16Array(float32.length);
				for (let i = 0; i < float32.length; i++) {
					const s = Math.max(-1, Math.min(1, float32[i]));
					int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
				}
				socket.send(int16.buffer);
			};

			sourceNode.connect(processorNode);
			processorNode.connect(audioContext.destination);
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Microphone access denied';
			onError?.(msg);
		}
	};

	socket.onmessage = (event) => {
		try {
			const data = JSON.parse(event.data);
			const transcript = data.channel?.alternatives?.[0]?.transcript;
			if (transcript) {
				onTranscript(transcript, !!data.is_final);
			}
		} catch {
			// Ignore non-JSON messages
		}
	};

	socket.onerror = () => {
		onError?.('WebSocket connection error');
	};

	socket.onclose = () => {
		onClose?.();
	};

	function stop() {
		stopped = true;

		processorNode?.disconnect();
		sourceNode?.disconnect();
		audioContext?.close();
		stream?.getTracks().forEach((t) => t.stop());

		if (socket.readyState === WebSocket.OPEN) {
			socket.send(JSON.stringify({ type: 'CloseStream' }));
			socket.close();
		}

		mediaRecorder = null;
		stream = null;
		audioContext = null;
		sourceNode = null;
		processorNode = null;
	}

	return { stop };
}
