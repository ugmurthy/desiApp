<script lang="ts">
	import { browser } from '$app/environment';
	import type { Snippet } from 'svelte';

	interface Props {
		open: boolean;
		size?: 'sm' | 'md' | 'lg' | 'xl';
		header?: Snippet;
		children: Snippet;
		footer?: Snippet;
		onclose?: () => void;
	}

	let { open = $bindable(), size = 'md', header, children, footer, onclose }: Props = $props();

	let modalEl: HTMLElement | undefined = $state();

	const sizeMap: Record<string, string> = {
		sm: '400px',
		md: '500px',
		lg: '600px',
		xl: '800px'
	};

	const maxWidth = $derived(sizeMap[size] ?? sizeMap.md);

	function close() {
		open = false;
		onclose?.();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') close();

		if (e.key === 'Tab' && modalEl) {
			const focusable = modalEl.querySelectorAll<HTMLElement>(
				'a[href], button, textarea, input, select, [tabindex]:not([tabindex="-1"])'
			);
			if (focusable.length === 0) return;
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (e.shiftKey && document.activeElement === first) {
				e.preventDefault();
				last.focus();
			} else if (!e.shiftKey && document.activeElement === last) {
				e.preventDefault();
				first.focus();
			}
		}
	}

	$effect(() => {
		if (!browser) return;
		if (open) {
			document.body.style.overflow = 'hidden';
			requestAnimationFrame(() => {
				const closeBtn = modalEl?.querySelector<HTMLElement>('button');
				closeBtn?.focus();
			});
		} else {
			document.body.style.overflow = '';
		}
	});
</script>

{#if open}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="fixed inset-0 z-[70] flex items-center justify-center p-4"
		onkeydown={handleKeydown}
	>
		<button
			class="absolute inset-0 bg-slate-900/50"
			aria-label="Close modal"
			onclick={close}
			tabindex="-1"
		></button>

		<div
			bind:this={modalEl}
			class="relative w-full animate-modal-in overflow-hidden rounded-xl border"
			style="
				max-width: {maxWidth};
				background-color: var(--color-bg);
				border-color: var(--color-border);
				box-shadow: var(--shadow-lg);
			"
			role="dialog"
			aria-modal="true"
		>
			<button
				onclick={close}
				aria-label="Close modal"
				class="absolute top-3 right-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-200"
				style="color: var(--color-text-secondary);"
			>
				<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
					<line x1="18" y1="6" x2="6" y2="18" />
					<line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>

			{#if header}
				<div class="border-b px-6 pt-6 pb-4" style="border-color: var(--color-border);">
					{@render header()}
				</div>
			{/if}

			<div class="px-6 py-4">
				{@render children()}
			</div>

			{#if footer}
				<div class="border-t px-6 pt-4 pb-6" style="border-color: var(--color-border);">
					{@render footer()}
				</div>
			{/if}
		</div>
	</div>
{/if}

<style>
	@keyframes modal-in {
		from {
			opacity: 0;
			transform: translateY(16px) scale(0.97);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}

	.animate-modal-in {
		animation: modal-in 300ms ease-out;
	}
</style>
