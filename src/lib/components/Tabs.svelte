<script lang="ts">
	import type { Snippet } from 'svelte';

	interface TabItem {
		id: string;
		label: string;
		content: Snippet;
	}

	interface Props {
		tabs: TabItem[];
		activeTab?: string;
	}

	let { tabs, activeTab }: Props = $props();

	let currentTab = $state(getInitialTab());

	function getInitialTab() {
		return activeTab ?? tabs[0]?.id ?? '';
	}
	let tabRefs = $state<Record<string, HTMLButtonElement>>({});
	let indicatorLeft = $state(0);
	let indicatorWidth = $state(0);

	$effect(() => {
		const el = tabRefs[currentTab];
		if (el) {
			const parent = el.parentElement;
			if (parent) {
				indicatorLeft = el.offsetLeft - parent.offsetLeft;
				indicatorWidth = el.offsetWidth;
			}
		}
	});

	function selectTab(id: string) {
		currentTab = id;
	}

	function handleKeydown(e: KeyboardEvent) {
		const currentIndex = tabs.findIndex((t) => t.id === currentTab);
		let nextIndex = currentIndex;

		if (e.key === 'ArrowRight') {
			e.preventDefault();
			nextIndex = (currentIndex + 1) % tabs.length;
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
		}

		if (nextIndex !== currentIndex) {
			currentTab = tabs[nextIndex].id;
			tabRefs[tabs[nextIndex].id]?.focus();
		}
	}
</script>

<div>
        <div class="tab-list-wrapper no-scrollbar" style="border-color: var(--color-border);">
                <!-- svelte-ignore a11y_interactive_supports_focus -->
                <div role="tablist" class="tab-list" onkeydown={handleKeydown}>
			{#each tabs as tab}
				<button
					bind:this={tabRefs[tab.id]}
					role="tab"
					id="tab-{tab.id}"
					aria-selected={currentTab === tab.id}
					aria-controls="tabpanel-{tab.id}"
					tabindex={currentTab === tab.id ? 0 : -1}
					class="tab-button"
					style="color: {currentTab === tab.id ? 'var(--color-primary)' : 'var(--color-text-secondary)'};"
					onclick={() => selectTab(tab.id)}
				>
					{tab.label}
				</button>
			{/each}
			<div
				class="tab-indicator"
				style="left: {indicatorLeft}px; width: {indicatorWidth}px; background-color: var(--color-primary);"
			></div>
		</div>
	</div>

	{#each tabs as tab}
		{#if currentTab === tab.id}
			<div
				role="tabpanel"
				id="tabpanel-{tab.id}"
				aria-labelledby="tab-{tab.id}"
				class="tab-panel"
			>
				{@render tab.content()}
			</div>
		{/if}
	{/each}
</div>

<style>
        .tab-list-wrapper {
                border-bottom: 1px solid var(--color-border);
                overflow-x: auto;
        }

        .tab-list {
                position: relative;
                display: inline-flex;
                gap: 0;
                min-width: max-content;
        }

	.tab-button {
		position: relative;
		padding: 0.75rem 1rem;
		font-size: 0.875rem;
		font-weight: 500;
		background: none;
		border: none;
		cursor: pointer;
		transition: color 200ms ease;
		white-space: nowrap;
	}

	.tab-button:hover {
		color: var(--color-text) !important;
	}

	.tab-indicator {
		position: absolute;
		bottom: 0;
		height: 2px;
		transition:
			left 300ms ease,
			width 300ms ease;
	}

	.tab-panel {
		padding-top: 1rem;
		animation: fade-in 200ms ease;
	}

	@keyframes fade-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
</style>
