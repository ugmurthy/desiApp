<script lang="ts">
	import { startDeepgramSession, type DeepgramSession } from '$lib/deepgram';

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
	let session: DeepgramSession | null = null;

	const displayText = $derived(finalTranscript + interimTranscript);

	async function start() {
		if (isListening) return;
		error = '';
		status = 'Connecting to Deepgram...';

		try {
			session = await startDeepgramSession({
				language: selectedLang,
				onTranscript: (text, isFinal) => {
					if (isFinal) {
						finalTranscript += text + ' ';
						interimTranscript = '';
					} else {
						interimTranscript = text;
					}
					onTranscript?.(finalTranscript + interimTranscript);
				},
				onOpen: () => {
					isListening = true;
					status = '🎙️ Listening... Speak now!';
				},
				onError: (msg) => {
					error = msg;
					status = `Error: ${msg}`;
					isListening = false;
				},
				onClose: () => {
					isListening = false;
					status = 'Stopped. Click start to listen again.';
				}
			});
		} catch (err) {
			const msg = err instanceof Error ? err.message : 'Failed to start';
			error = msg;
			status = `Error: ${msg}`;
		}
	}

	function stop() {
		session?.stop();
		session = null;
		isListening = false;
		status = 'Stopped. Click start to listen again.';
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
			stop();
		}
		selectedLang = newLang;
	}
</script>

<div
	class="mx-auto w-full max-w-2xl rounded-lg p-6 text-center sm:p-8"
	style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
>
	<h2 class="mb-4 text-2xl font-bold sm:text-3xl" style="color: var(--color-text);">
		🎤 Deepgram Speech to Text
	</h2>

	<div class="mb-4 flex items-center justify-center gap-2">
		<label for="dg-lang-select" class="text-sm font-medium" style="color: var(--color-text-secondary);">
			Language:
		</label>
		<select
			id="dg-lang-select"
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

	{#if error}
		<div
			class="mb-4 rounded-lg p-3 text-left text-sm"
			style="background-color: #ffebee; color: #c62828; border-left: 4px solid #f44336;"
		>
			{error}
		</div>
	{/if}

	<textarea
		readonly
		value={displayText}
		{placeholder}
		class="mb-4 min-h-[200px] w-full resize-y rounded-lg border px-4 py-3 text-base leading-relaxed"
		style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
	></textarea>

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
</div>
