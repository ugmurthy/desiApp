<script lang="ts">
	interface Props {
		variant?: 'text' | 'avatar' | 'card' | 'image';
		width?: string;
		height?: string;
		lines?: number;
	}

	let { variant = 'text', width, height, lines = 1 }: Props = $props();

	const defaults = $derived({
		text: { width: '100%', height: '1rem', radius: '0.25rem' },
		avatar: { width: '3rem', height: '3rem', radius: '9999px' },
		card: { width: '100%', height: '12rem', radius: '0.5rem' },
		image: { width: '100%', height: '12rem', radius: '0.375rem' }
	});

	const resolvedWidth = $derived(width ?? defaults[variant].width);
	const resolvedHeight = $derived(height ?? defaults[variant].height);
	const borderRadius = $derived(defaults[variant].radius);
</script>

{#if variant === 'text' && lines > 1}
	<div class="skeleton-lines" style="width: {resolvedWidth};">
		{#each Array(lines) as _, i}
			<div
				class="skeleton"
				style="
					width: {i === lines - 1 ? '60%' : '100%'};
					height: {resolvedHeight};
					border-radius: {borderRadius};
				"
			></div>
		{/each}
	</div>
{:else}
	<div
		class="skeleton"
		style="
			width: {resolvedWidth};
			height: {resolvedHeight};
			border-radius: {borderRadius};
		"
	></div>
{/if}

<style>
	.skeleton {
		background-color: #e2e8f0;
		animation: pulse 1.5s ease-in-out infinite;
	}

	:global(.dark) .skeleton {
		background-color: #334155;
	}

	.skeleton-lines {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	@keyframes pulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.5;
		}
	}
</style>
