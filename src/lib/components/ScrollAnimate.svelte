<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';

	interface Props {
		children: Snippet;
		variant?: 'fade-in' | 'slide-up' | 'scale-in';
		once?: boolean;
		threshold?: number;
		delay?: number;
		duration?: number;
	}

	let {
		children,
		variant = 'fade-in',
		once = true,
		threshold = 0.15,
		delay = 0,
		duration = 600
	}: Props = $props();

	let el: HTMLDivElement;
	let visible = $state(false);

	onMount(() => {
		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting) {
						visible = true;
						if (once) observer.unobserve(el);
					} else if (!once) {
						visible = false;
					}
				}
			},
			{ threshold }
		);
		observer.observe(el);
		return () => observer.disconnect();
	});
</script>

<div
	bind:this={el}
	class="scroll-animate {variant}"
	class:visible
	style="--sa-delay: {delay}ms; --sa-duration: {duration}ms;"
>
	{@render children()}
</div>

<style>
	.scroll-animate {
		transition-property: opacity, transform;
		transition-duration: var(--sa-duration);
		transition-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
		transition-delay: var(--sa-delay);
	}

	.fade-in {
		opacity: 0;
	}
	.fade-in.visible {
		opacity: 1;
	}

	.slide-up {
		opacity: 0;
		transform: translateY(40px);
	}
	.slide-up.visible {
		opacity: 1;
		transform: translateY(0);
	}

	.scale-in {
		opacity: 0;
		transform: scale(0.92);
	}
	.scale-in.visible {
		opacity: 1;
		transform: scale(1);
	}
</style>
