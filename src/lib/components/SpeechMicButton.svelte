<script lang="ts">
	/* eslint-disable @typescript-eslint/no-explicit-any */
	interface Props {
		lang?: string;
		onTranscript?: (text: string) => void;
		title?: string;
	}

	let {
		lang = 'en-US',
		onTranscript,
		title = 'Dictate'
	}: Props = $props();

	let isListening = $state(false);
	let recognition: any = $state(null);
	let supported = $state(true);

	$effect(() => {
		const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
		if (!SpeechRecognitionCtor) {
			supported = false;
			return;
		}

		const rec = new SpeechRecognitionCtor();
		rec.continuous = true;
		rec.interimResults = false;
		rec.lang = lang;

		rec.onstart = () => {
			isListening = true;
		};

		rec.onend = () => {
			isListening = false;
		};

		rec.onresult = (event: any) => {
			for (let i = event.resultIndex; i < event.results.length; i++) {
				if (event.results[i].isFinal) {
					onTranscript?.(event.results[i][0].transcript);
				}
			}
		};

		rec.onerror = () => {
			isListening = false;
		};

		recognition = rec;

		return () => {
			rec.abort();
		};
	});

	function toggle() {
		if (isListening) {
			recognition?.stop();
		} else {
			recognition?.start();
		}
	}
</script>

{#if supported}
	<button
		type="button"
		onclick={toggle}
		{title}
		class="flex h-9 w-9 items-center justify-center rounded-lg border transition-all hover:scale-105 active:scale-95"
		style="
			background-color: {isListening ? '#f44336' : 'var(--color-bg)'};
			border-color: {isListening ? '#f44336' : 'var(--color-border)'};
			color: {isListening ? '#ffffff' : 'var(--color-text-secondary)'};
		"
	>
		<svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
			<path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
			<line x1="12" x2="12" y1="19" y2="22"/>
			<line x1="8" x2="8" y1="22" y2="19"/>
			<line x1="16" x2="16" y1="22" y2="19"/>
		</svg>
	</button>
{/if}
