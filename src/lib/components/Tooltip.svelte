<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		children: Snippet;
		text: string;
		position?: 'top' | 'bottom' | 'left' | 'right';
	}

	let { children, text, position = 'top' }: Props = $props();

	let visible = $state(false);
	let timeout: ReturnType<typeof setTimeout> | undefined;

	const tooltipId = $derived(`tooltip-${Math.random().toString(36).slice(2, 9)}`);

	function show() {
		timeout = setTimeout(() => {
			visible = true;
		}, 300);
	}

	function hide() {
		clearTimeout(timeout);
		visible = false;
	}
</script>

<span
	role="group"
	class="tooltip-wrapper"
	onmouseenter={show}
	onmouseleave={hide}
	onfocus={show}
	onblur={hide}
	aria-describedby={visible ? tooltipId : undefined}
>
	{@render children()}
	<div
		id={tooltipId}
		role="tooltip"
		class="tooltip tooltip-{position}"
		class:tooltip-visible={visible}
	>
		{text}
		<span class="tooltip-arrow tooltip-arrow-{position}"></span>
	</div>
</span>

<style>
	.tooltip-wrapper {
		position: relative;
		display: inline-block;
	}

	.tooltip {
		position: absolute;
		z-index: 50;
		max-width: 200px;
		padding: 0.375rem 0.5rem;
		font-size: 0.75rem;
		line-height: 1rem;
		color: #ffffff;
		background-color: #1e293b;
		border-radius: 0.375rem;
		opacity: 0;
		pointer-events: none;
		transition: opacity 150ms ease-out;
		white-space: normal;
		word-wrap: break-word;
	}

	.tooltip-visible {
		opacity: 1;
	}

	.tooltip-top {
		bottom: 100%;
		left: 50%;
		transform: translateX(-50%);
		margin-bottom: 8px;
	}

	.tooltip-bottom {
		top: 100%;
		left: 50%;
		transform: translateX(-50%);
		margin-top: 8px;
	}

	.tooltip-left {
		right: 100%;
		top: 50%;
		transform: translateY(-50%);
		margin-right: 8px;
	}

	.tooltip-right {
		left: 100%;
		top: 50%;
		transform: translateY(-50%);
		margin-left: 8px;
	}

	.tooltip-arrow {
		position: absolute;
		width: 0;
		height: 0;
		border: 5px solid transparent;
	}

	.tooltip-arrow-top {
		top: 100%;
		left: 50%;
		transform: translateX(-50%);
		border-top-color: #1e293b;
	}

	.tooltip-arrow-bottom {
		bottom: 100%;
		left: 50%;
		transform: translateX(-50%);
		border-bottom-color: #1e293b;
	}

	.tooltip-arrow-left {
		left: 100%;
		top: 50%;
		transform: translateY(-50%);
		border-left-color: #1e293b;
	}

	.tooltip-arrow-right {
		right: 100%;
		top: 50%;
		transform: translateY(-50%);
		border-right-color: #1e293b;
	}
</style>
