<script lang="ts">
	import { startDeepgramSession, type DeepgramSession } from '$lib/deepgram';

	interface Props {
		lang?: string;
		onTranscript?: (text: string) => void;
		title?: string;
	}

	let {
		lang = 'en-US',
		onTranscript,
		title = 'Dictate (Deepgram)'
	}: Props = $props();

	let isListening = $state(false);
	let session: DeepgramSession | null = null;

	async function toggle() {
		if (isListening) {
			session?.stop();
			session = null;
			isListening = false;
		} else {
			try {
				session = await startDeepgramSession({
					language: lang,
					onTranscript: (text, isFinal) => {
						if (isFinal) {
							onTranscript?.(text);
						}
					},
					onOpen: () => {
						isListening = true;
					},
					onError: () => {
						isListening = false;
					},
					onClose: () => {
						isListening = false;
					}
				});
			} catch {
				isListening = false;
			}
		}
	}
</script>

<button
	type="button"
	onclick={toggle}
	{title}
	class="flex items-center justify-center transition-all hover:scale-105 active:scale-95"
	style="
		background-color: {isListening ? '#f44336' : 'transparent'};
		border-radius: {isListening ? '0.5rem' : '0'};
		padding: {isListening ? '0.25rem' : '0'};
		color: {isListening ? '#ffffff' : 'var(--color-text-secondary)'};
	"
>
	<svg class="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
		<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
		<path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
		<line x1="12" x2="12" y1="19" y2="22"/>
		<line x1="8" x2="8" y1="22" y2="19"/>
		<line x1="16" x2="16" y1="22" y2="19"/>
	</svg>
</button>
