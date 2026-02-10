<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		header?: Snippet;
		children: Snippet;
		footer?: Snippet;
		image?: Snippet;
	}

	let { header, children, footer, image }: Props = $props();
</script>

<div
        class="card overflow-hidden rounded-lg border transition-all duration-300 ease-out sm:hover:-translate-y-0.5"
>
	{#if image}
		<div class="aspect-video overflow-hidden">
			{@render image()}
		</div>
	{/if}

	{#if header}
		<div class="border-b px-6 py-4" style="border-color: var(--color-border);">
			{@render header()}
		</div>
	{/if}

        <div class="px-4 py-3 sm:px-6 sm:py-4">
                {@render children()}
        </div>

	{#if footer}
        <div class="border-t px-4 py-3 sm:px-6 sm:py-4" style="border-color: var(--color-border);">
                {@render footer()}
        </div>
	{/if}
</div>

<style>
	.card {
		background-color: var(--color-bg);
		border-color: var(--color-border);
		box-shadow: var(--shadow-md);
	}

	.card:hover {
		box-shadow: var(--shadow-lg);
	}

	:global(.dark) .card {
		border-color: transparent;
	}
</style>
