<script lang="ts">
	import { onMount } from 'svelte';

	interface Props {
		math: string;
		displayMode?: boolean;
	}

	let { math, displayMode = false }: Props = $props();

	let rendered = $state('');
	let error = $state('');
	let loading = $state(true);

	onMount(async () => {
		try {
			const katex = (await import('katex')).default;

			const linkId = 'katex-css';
			if (!document.getElementById(linkId)) {
				const link = document.createElement('link');
				link.id = linkId;
				link.rel = 'stylesheet';
				link.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.28/dist/katex.min.css';
				document.head.appendChild(link);
			}

			rendered = katex.renderToString(math, {
				displayMode,
				throwOnError: true,
				output: 'htmlAndMathml'
			});
		} catch (err) {
			error = err instanceof Error ? err.message : 'Failed to render math';
		} finally {
			loading = false;
		}
	});
</script>

{#if loading}
	{#if displayMode}
		<div
			class="my-4 flex items-center justify-center py-4 text-sm"
			style="color: var(--color-text-secondary);"
		>
			Loading math…
		</div>
	{:else}
		<span class="text-sm" style="color: var(--color-text-secondary);">…</span>
	{/if}
{:else if error}
	{#if displayMode}
		<div
			class="my-4 overflow-x-auto rounded-lg px-4 py-3 font-mono text-sm"
			style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border); color: var(--color-text-secondary);"
		>
			{math}
			<div class="mt-1 text-xs" style="color: red;">{error}</div>
		</div>
	{:else}
		<span
			class="rounded px-1 font-mono text-sm"
			style="background-color: var(--color-bg-secondary); color: var(--color-text-secondary);"
			title={error}
		>
			{math}
		</span>
	{/if}
{:else if displayMode}
	<div class="math-rendered my-4 overflow-x-auto text-center" style="color: var(--color-text);">
		{@html rendered}
	</div>
{:else}
	<span class="math-rendered" style="color: var(--color-text);">
		{@html rendered}
	</span>
{/if}
