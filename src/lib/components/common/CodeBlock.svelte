<script lang="ts">
	import { onMount } from 'svelte';

	interface Props {
		code: string;
		language?: string;
		showLineNumbers?: boolean;
	}

	let { code, language = 'text', showLineNumbers = false }: Props = $props();

	let highlightedHtml = $state('');
	let copied = $state(false);
	let containerEl: HTMLElement | undefined = $state();

	onMount(async () => {
		const { codeToHtml } = await import('shiki');
		highlightedHtml = await codeToHtml(code, {
			lang: language,
			themes: {
				light: 'github-light',
				dark: 'github-dark'
			},
			defaultColor: false
		});
	});

	function markCopied() {
		copied = true;
		setTimeout(() => { copied = false; }, 2000);
	}

	function copyCode() {
		const blob = new Blob([code], { type: 'text/plain' });
		const item = new ClipboardItem({ 'text/plain': blob });
		navigator.clipboard.write([item]).then(markCopied).catch(() => {
			navigator.clipboard.writeText(code).then(markCopied).catch(() => {
				const textarea = document.createElement('textarea');
				textarea.value = code;
				textarea.setAttribute('readonly', '');
				textarea.style.position = 'fixed';
				textarea.style.left = '-9999px';
				textarea.style.fontSize = '16px';
				document.body.appendChild(textarea);
				const range = document.createRange();
				range.selectNodeContents(textarea);
				const sel = window.getSelection();
				sel?.removeAllRanges();
				sel?.addRange(range);
				textarea.setSelectionRange(0, code.length);
				document.execCommand('copy');
				document.body.removeChild(textarea);
				markCopied();
			});
		});
	}

	const languageLabel = $derived(language.toUpperCase());
</script>

<div
	bind:this={containerEl}
	class="code-block group relative my-4 overflow-hidden rounded-lg"
	style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
>
	<div
		class="flex items-center justify-between px-4 py-2 text-xs font-mono"
		style="border-bottom: 1px solid var(--color-border); color: var(--color-text-secondary);"
	>
		<span>{languageLabel}</span>
		<button
			onclick={copyCode}
			class="flex items-center gap-1 rounded px-2 py-1 text-xs transition-colors duration-150 hover:opacity-80"
			style="color: var(--color-text-secondary);"
			aria-label="Copy code"
		>
			{#if copied}
				<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<polyline points="20 6 9 17 4 12" />
				</svg>
				Copied
			{:else}
				<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
					<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
				</svg>
				Copy
			{/if}
		</button>
	</div>

	<div class="overflow-x-auto p-4 text-sm {showLineNumbers ? 'line-numbers' : ''}">
		{#if highlightedHtml}
			{@html highlightedHtml}
		{:else}
			<pre style="color: var(--color-text);"><code>{code}</code></pre>
		{/if}
	</div>
</div>

<style>
	.code-block :global(pre) {
		margin: 0;
		padding: 0;
		background: transparent !important;
	}

	.code-block :global(code) {
		font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace;
		font-size: 0.875rem;
		line-height: 1.7;
	}

	.code-block :global(.shiki) {
		background: transparent !important;
	}

	.line-numbers :global(.shiki code) {
		counter-reset: line;
	}

	.line-numbers :global(.shiki code .line::before) {
		counter-increment: line;
		content: counter(line);
		display: inline-block;
		width: 2rem;
		margin-right: 1rem;
		text-align: right;
		color: var(--color-text-secondary);
		opacity: 0.5;
	}

	:global(.dark) .code-block :global(.shiki .shiki-light) {
		display: none;
	}

	:global(:not(.dark)) .code-block :global(.shiki .shiki-dark) {
		display: none;
	}

	:global(.dark) .code-block :global(.shiki) {
		background-color: var(--color-bg-secondary) !important;
	}

	:global(:not(.dark)) .code-block :global(.shiki) {
		background-color: var(--color-bg-secondary) !important;
	}
</style>
