<script lang="ts">
	/* eslint-disable @typescript-eslint/no-explicit-any */
	interface Props {
		lang?: string;
		placeholder?: string;
		onTranscript?: (text: string) => void;
	}

	let {
		lang = 'en-US',
		placeholder = 'Your transcribed text will appear here...',
		onTranscript
	}: Props = $props();

	const LANGUAGES = [
		{ code: 'en-US', label: 'English (US)' },
		{ code: 'fr-FR', label: 'French' },
		{ code: 'de-DE', label: 'German' },
		{ code: 'hi-IN', label: 'Hindi' },
		{ code: 'kn-IN', label: 'Kannada' }
	];

	let selectedLang = $state('en-US');

	$effect(() => {
		selectedLang = lang;
	});
	let isListening = $state(false);
	let finalTranscript = $state('');
	let interimTranscript = $state('');
	let status = $state('Click start to begin speaking...');
	let error = $state('');
	let supported = $state(true);
	let recognition: any = $state(null);

	const displayText = $derived(finalTranscript + interimTranscript);

	$effect(() => {
		const SpeechRecognitionCtor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
		if (!SpeechRecognitionCtor) {
			supported = false;
			error = 'Speech Recognition is not supported in this browser. Please use Chrome, Edge, or Safari.';
			status = 'Speech recognition unavailable.';
			return;
		}

		const lang = selectedLang;
		const rec = new SpeechRecognitionCtor();
		rec.continuous = true;
		rec.interimResults = true;
		rec.lang = lang;

		rec.onstart = () => {
			isListening = true;
			status = '🎙️ Listening... Speak now!';
		};

		rec.onend = () => {
			isListening = false;
			status = 'Stopped. Click start to listen again.';
		};

		rec.onresult = (event: any) => {
			let interim = '';
			for (let i = event.resultIndex; i < event.results.length; i++) {
				const transcript = event.results[i][0].transcript;
				if (event.results[i].isFinal) {
					finalTranscript += transcript + ' ';
				} else {
					interim += transcript;
				}
			}
			interimTranscript = interim;
			onTranscript?.(finalTranscript + interim);
		};

		rec.onerror = (event: any) => {
			let message = 'Error occurred: ';
			switch (event.error) {
				case 'not-allowed':
					message += 'Microphone permission denied. Please allow access.';
					break;
				case 'no-speech':
					message += 'No speech detected.';
					break;
				default:
					message += event.error;
			}
			status = message;
		};

		recognition = rec;

		return () => {
			rec.abort();
		};
	});

	function start() {
		recognition?.start();
	}

	function stop() {
		recognition?.stop();
	}

	function clear() {
		finalTranscript = '';
		interimTranscript = '';
		status = 'Cleared. Click start to begin.';
		onTranscript?.('');
	}

	async function copy() {
		if (!displayText) return;
		try {
			await navigator.clipboard.writeText(displayText);
			status = 'Copied to clipboard!';
			setTimeout(() => {
				status = 'Click start to begin speaking...';
			}, 2000);
		} catch {
			const textArea = document.createElement('textarea');
			textArea.value = displayText;
			document.body.appendChild(textArea);
			textArea.select();
			document.execCommand('copy');
			document.body.removeChild(textArea);
			status = 'Copied to clipboard (fallback)!';
		}
	}

	function handleLangChange(e: Event) {
		const newLang = (e.target as HTMLSelectElement).value;
		if (isListening) {
			recognition?.stop();
		}
		selectedLang = newLang;
	}
</script>

<div
	class="mx-auto w-full max-w-2xl rounded-lg p-6 text-center sm:p-8"
	style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
>
	<h2 class="mb-4 text-2xl font-bold sm:text-3xl" style="color: var(--color-text);">
		🎤 Speech to Text
	</h2>

	<div class="mb-4 flex items-center justify-center gap-2">
		<label for="lang-select" class="text-sm font-medium" style="color: var(--color-text-secondary);">
			Language:
		</label>
		<select
			id="lang-select"
			value={selectedLang}
			onchange={handleLangChange}
			disabled={isListening}
			class="h-9 rounded-lg border px-3 text-sm"
			style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
		>
			{#each LANGUAGES as { code, label }}
				<option value={code}>{label}</option>
			{/each}
		</select>
	</div>

	<p class="mb-4 min-h-[1.2em] text-sm italic" style="color: var(--color-text-secondary);">
		{status}
	</p>

	<textarea
		readonly
		value={displayText}
		{placeholder}
		class="mb-4 min-h-[200px] w-full resize-y rounded-lg border px-4 py-3 text-base leading-relaxed"
		style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
	></textarea>

	{#if supported}
		<div class="flex flex-wrap items-center justify-center gap-3">
			<button
				onclick={start}
				disabled={isListening}
				title="Start Recording"
				class="flex h-12 w-12 items-center justify-center rounded-full text-white transition-all hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
				style="background-color: #4CAF50;"
			>
				<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
					<path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
					<line x1="12" x2="12" y1="19" y2="22"/>
					<line x1="8" x2="8" y1="22" y2="19"/>
					<line x1="16" x2="16" y1="22" y2="19"/>
				</svg>
			</button>

			<button
				onclick={stop}
				disabled={!isListening}
				title="Stop Recording"
				class="flex h-12 w-12 items-center justify-center rounded-full text-white transition-all hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
				style="background-color: #f44336;"
			>
				<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
				</svg>
			</button>

			<button
				onclick={clear}
				title="Clear"
				class="flex h-12 w-12 items-center justify-center rounded-full text-white transition-all hover:scale-105 active:scale-95"
				style="background-color: #9e9e9e;"
			>
				<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<polyline points="3 6 5 6 21 6"></polyline>
					<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
					<line x1="10" x2="10" y1="11" y2="17"></line>
					<line x1="14" x2="14" y1="11" y2="17"></line>
				</svg>
			</button>

			<button
				onclick={copy}
				title="Copy to Clipboard"
				class="flex h-12 w-12 items-center justify-center rounded-full text-white transition-all hover:scale-105 active:scale-95"
				style="background-color: var(--color-primary);"
			>
				<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
					<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
				</svg>
			</button>
		</div>
	{:else}
		<div
			class="rounded-lg p-4 text-left text-sm"
			style="background-color: #ffebee; color: #c62828; border-left: 4px solid #f44336;"
		>
			{error}
		</div>
	{/if}
</div>
