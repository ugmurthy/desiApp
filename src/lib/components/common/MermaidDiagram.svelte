<script lang="ts">
	import { onMount } from 'svelte';

	interface Props {
		code: string;
	}

	let { code }: Props = $props();

	let svgHtml = $state('');
	let loading = $state(true);
	let errorMsg = $state('');

	const uniqueId = `mermaid-${Math.random().toString(36).slice(2, 10)}`;

	onMount(async () => {
		try {
			const { default: mermaid } = await import('mermaid');
			const isDark = document.documentElement.classList.contains('dark');
			mermaid.initialize({
				startOnLoad: false,
				theme: isDark ? 'dark' : 'default',
				fontFamily:
					'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
			});
			const { svg } = await mermaid.render(uniqueId, code);
			svgHtml = svg;
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : 'Failed to render diagram';
		} finally {
			loading = false;
		}
	});
</script>

<div
	class="mermaid-diagram my-4 overflow-hidden rounded-lg"
	style="background-color: var(--color-bg-secondary); border: 1px solid var(--color-border);"
>
	<div
		class="flex items-center px-4 py-2 text-xs font-mono"
		style="border-bottom: 1px solid var(--color-border); color: var(--color-text-secondary);"
	>
		<span>MERMAID</span>
	</div>

	<div class="overflow-x-auto p-4">
		{#if loading}
			<div class="flex items-center justify-center py-8" style="color: var(--color-text-secondary);">
				<svg
					class="mr-2 h-5 w-5 animate-spin"
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 24 24"
				>
					<circle
						class="opacity-25"
						cx="12"
						cy="12"
						r="10"
						stroke="currentColor"
						stroke-width="4"
					></circle>
					<path
						class="opacity-75"
						fill="currentColor"
						d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
					></path>
				</svg>
				<span class="text-sm">Rendering diagram...</span>
			</div>
		{:else if errorMsg}
			<div
				class="rounded px-4 py-3 text-sm"
				style="background-color: color-mix(in srgb, var(--color-primary) 10%, transparent); color: var(--color-primary); border: 1px solid var(--color-primary);"
			>
				<p class="font-medium">Diagram Error</p>
				<p class="mt-1 opacity-80">{errorMsg}</p>
			</div>
		{:else}
			<div class="mermaid-svg flex justify-center">
				{@html svgHtml}
			</div>
		{/if}
	</div>
</div>

<style>
	.mermaid-svg :global(svg) {
		max-width: 100%;
		height: auto;
	}
</style>
