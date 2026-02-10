<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		variant?: 'primary' | 'secondary';
		size?: 'sm' | 'md' | 'lg';
		disabled?: boolean;
		loading?: boolean;
		href?: string;
		onclick?: (e: MouseEvent) => void;
		children: Snippet;
	}

	let {
		variant = 'primary',
		size = 'md',
		disabled = false,
		loading = false,
		href,
		onclick,
		children
	}: Props = $props();

        const sizeClasses = $derived(
                size === 'sm'
                        ? 'px-3 py-2 text-sm rounded-lg'
                        : size === 'lg'
                                ? 'px-8 py-3.5 text-lg rounded-full'
                                : 'px-5 py-2.5 text-base rounded-xl'
        );
</script>

{#if href && !disabled}
	<a
		{href}
		class="inline-flex items-center justify-center gap-2 font-semibold
			transition-all duration-200 ease-out
			focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]
			{sizeClasses}"
		style="
			background-color: {variant === 'primary' ? 'var(--color-primary)' : 'var(--color-bg-secondary)'};
			color: {variant === 'primary' ? '#ffffff' : 'var(--color-text)'};
			border: {variant === 'secondary' ? '1px solid var(--color-border)' : 'none'};
		"
		onmouseenter={(e) => {
			const t = e.currentTarget as HTMLElement;
			t.style.transform = 'scale(1.02)';
			t.style.boxShadow = 'var(--shadow-lg)';
		}}
		onmouseleave={(e) => {
			const t = e.currentTarget as HTMLElement;
			t.style.transform = 'scale(1)';
			t.style.boxShadow = 'none';
		}}
		onmousedown={(e) => {
			(e.currentTarget as HTMLElement).style.transform = 'scale(0.98)';
		}}
		onmouseup={(e) => {
			(e.currentTarget as HTMLElement).style.transform = 'scale(1.02)';
		}}
	>
		{@render children()}
	</a>
{:else}
	<button
		{disabled}
		{onclick}
		class="inline-flex items-center justify-center gap-2 font-semibold
			transition-all duration-200 ease-out
			focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]
			disabled:cursor-not-allowed disabled:opacity-50
			{sizeClasses}"
		style="
			background-color: {variant === 'primary' ? 'var(--color-primary)' : 'var(--color-bg-secondary)'};
			color: {variant === 'primary' ? '#ffffff' : 'var(--color-text)'};
			border: {variant === 'secondary' ? '1px solid var(--color-border)' : 'none'};
		"
		onmouseenter={(e) => {
			if (disabled || loading) return;
			const t = e.currentTarget as HTMLElement;
			t.style.transform = 'scale(1.02)';
			t.style.boxShadow = 'var(--shadow-lg)';
		}}
		onmouseleave={(e) => {
			const t = e.currentTarget as HTMLElement;
			t.style.transform = 'scale(1)';
			t.style.boxShadow = 'none';
		}}
		onmousedown={(e) => {
			if (disabled || loading) return;
			(e.currentTarget as HTMLElement).style.transform = 'scale(0.98)';
		}}
		onmouseup={(e) => {
			if (disabled || loading) return;
			(e.currentTarget as HTMLElement).style.transform = 'scale(1.02)';
		}}
	>
		{#if loading}
			<svg class="h-4 w-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
				<circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
				<path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
			</svg>
		{/if}
		{@render children()}
	</button>
{/if}
