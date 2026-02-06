<script lang="ts">
	import type { Snippet } from 'svelte';

	interface AccordionItem {
		id: string;
		title: string;
		content: Snippet;
	}

	interface Props {
		items: AccordionItem[];
		exclusive?: boolean;
	}

	let { items, exclusive = false }: Props = $props();

	let openItems = $state<Set<string>>(new Set());

	function toggle(id: string) {
		const next = new Set(openItems);
		if (next.has(id)) {
			next.delete(id);
		} else {
			if (exclusive) next.clear();
			next.add(id);
		}
		openItems = next;
	}

	function handleKeydown(e: KeyboardEvent, id: string) {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			toggle(id);
		}
	}
</script>

<div class="divide-y" style="border-color: var(--color-border);">
	{#each items as item}
		{@const isOpen = openItems.has(item.id)}
		<div>
			<button
				class="flex w-full items-center justify-between py-4 text-left text-base font-medium transition-colors duration-200"
				style="color: var(--color-text);"
				aria-expanded={isOpen}
				aria-controls="accordion-panel-{item.id}"
				id="accordion-header-{item.id}"
				onclick={() => toggle(item.id)}
				onkeydown={(e) => handleKeydown(e, item.id)}
			>
				<span>{item.title}</span>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					width="20"
					height="20"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					class="shrink-0 transition-transform duration-300 ease-out"
					style="color: var(--color-text-secondary); transform: rotate({isOpen ? '180' : '0'}deg);"
				>
					<polyline points="6 9 12 15 18 9" />
				</svg>
			</button>

			<div
				id="accordion-panel-{item.id}"
				role="region"
				aria-labelledby="accordion-header-{item.id}"
				class="accordion-content"
				class:accordion-open={isOpen}
			>
				<div class="pb-4" style="color: var(--color-text-secondary);">
					{@render item.content()}
				</div>
			</div>
		</div>
	{/each}
</div>

<style>
	.accordion-content {
		display: grid;
		grid-template-rows: 0fr;
		transition: grid-template-rows 300ms ease-out;
	}

	.accordion-content.accordion-open {
		grid-template-rows: 1fr;
	}

	.accordion-content > div {
		overflow: hidden;
	}

	.divide-y > :not(:first-child) {
		border-top: 1px solid var(--color-border);
	}
</style>
