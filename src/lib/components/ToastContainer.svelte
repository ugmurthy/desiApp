<script lang="ts">
	import { toastStore, type Toast } from '$lib/stores/toast';

	let toasts: Toast[] = $state([]);
	let hoveredId: string | null = $state(null);
	let timers = new Map<string, { timeout: ReturnType<typeof setTimeout>; start: number; remaining: number }>();

	toastStore.subscribe((value) => {
		toasts = value;
	});

	function startTimer(toast: Toast) {
		clearTimer(toast.id);
		const start = Date.now();
		const timeout = setTimeout(() => {
			toastStore.removeToast(toast.id);
		}, toast.duration);
		timers.set(toast.id, { timeout, start, remaining: toast.duration });
	}

	function pauseTimer(id: string) {
		const timer = timers.get(id);
		if (!timer) return;
		clearTimeout(timer.timeout);
		const elapsed = Date.now() - timer.start;
		timer.remaining = Math.max(timer.remaining - elapsed, 0);
	}

	function resumeTimer(id: string) {
		const timer = timers.get(id);
		if (!timer) return;
		timer.start = Date.now();
		timer.timeout = setTimeout(() => {
			toastStore.removeToast(id);
		}, timer.remaining);
	}

	function clearTimer(id: string) {
		const timer = timers.get(id);
		if (timer) {
			clearTimeout(timer.timeout);
			timers.delete(id);
		}
	}

	function handleMouseEnter(id: string) {
		hoveredId = id;
		pauseTimer(id);
	}

	function handleMouseLeave(id: string) {
		hoveredId = null;
		resumeTimer(id);
	}

	$effect(() => {
		for (const toast of toasts) {
			if (!timers.has(toast.id)) {
				startTimer(toast);
			}
		}

		const currentIds = new Set(toasts.map((t) => t.id));
		for (const id of timers.keys()) {
			if (!currentIds.has(id)) {
				clearTimer(id);
			}
		}
	});

	const variantColors: Record<Toast['variant'], string> = {
		success: 'var(--color-primary)',
		error: '#ef4444',
		warning: '#f59e0b',
		info: '#3b82f6'
	};
</script>

{#snippet icon(variant: Toast['variant'])}
	{#if variant === 'success'}
		<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
			<polyline points="22 4 12 14.01 9 11.01" />
		</svg>
	{:else if variant === 'error'}
		<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<circle cx="12" cy="12" r="10" />
			<line x1="15" y1="9" x2="9" y2="15" />
			<line x1="9" y1="9" x2="15" y2="15" />
		</svg>
	{:else if variant === 'warning'}
		<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
			<line x1="12" y1="9" x2="12" y2="13" />
			<line x1="12" y1="17" x2="12.01" y2="17" />
		</svg>
	{:else}
		<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<circle cx="12" cy="12" r="10" />
			<line x1="12" y1="16" x2="12" y2="12" />
			<line x1="12" y1="8" x2="12.01" y2="8" />
		</svg>
	{/if}
{/snippet}

<div class="toast-container">
	{#each toasts as toast (toast.id)}
		<div
			class="toast"
			style="border-left-color: {variantColors[toast.variant]};"
			role="alert"
			onmouseenter={() => handleMouseEnter(toast.id)}
			onmouseleave={() => handleMouseLeave(toast.id)}
		>
			<div class="toast-body">
				<span class="toast-icon" style="color: {variantColors[toast.variant]};">
					{@render icon(toast.variant)}
				</span>
				<div class="toast-content">
					<p class="toast-title">{toast.title}</p>
					{#if toast.description}
						<p class="toast-description">{toast.description}</p>
					{/if}
					{#if toast.action}
						<button
							class="toast-action"
							style="color: {variantColors[toast.variant]};"
							onclick={toast.action.onclick}
						>
							{toast.action.label}
						</button>
					{/if}
				</div>
				<button
					class="toast-close"
					aria-label="Close toast"
					onclick={() => toastStore.removeToast(toast.id)}
				>
					<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<line x1="18" y1="6" x2="6" y2="18" />
						<line x1="6" y1="6" x2="18" y2="18" />
					</svg>
				</button>
			</div>
			<div
				class="toast-progress"
				style="
					background-color: {variantColors[toast.variant]};
					animation-duration: {toast.duration}ms;
					animation-play-state: {hoveredId === toast.id ? 'paused' : 'running'};
				"
			></div>
		</div>
	{/each}
</div>

<style>
	.toast-container {
		position: fixed;
		top: 1rem;
		right: 1rem;
		z-index: 50;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		pointer-events: none;
	}

	.toast {
		pointer-events: auto;
		width: 360px;
		max-width: calc(100vw - 2rem);
		overflow: hidden;
		border-radius: 0.5rem;
		border: 1px solid var(--color-border);
		border-left: 4px solid;
		background-color: var(--color-bg);
		box-shadow: var(--shadow-lg);
		animation: slide-in 300ms ease-out;
	}

	.toast-body {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 0.875rem 1rem;
	}

	.toast-icon {
		flex-shrink: 0;
		margin-top: 1px;
	}

	.toast-content {
		flex: 1;
		min-width: 0;
	}

	.toast-title {
		margin: 0;
		font-weight: 600;
		font-size: 0.875rem;
		line-height: 1.25rem;
		color: var(--color-text);
	}

	.toast-description {
		margin: 0.25rem 0 0;
		font-size: 0.8125rem;
		line-height: 1.125rem;
		color: var(--color-text-secondary);
	}

	.toast-action {
		margin-top: 0.5rem;
		padding: 0;
		border: none;
		background: none;
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
		text-decoration: underline;
		text-underline-offset: 2px;
	}

	.toast-close {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.5rem;
		height: 1.5rem;
		padding: 0;
		border: none;
		border-radius: 0.25rem;
		background: none;
		color: var(--color-text-secondary);
		cursor: pointer;
		transition: color 200ms;
	}

	.toast-close:hover {
		color: var(--color-text);
	}

	.toast-progress {
		height: 3px;
		width: 100%;
		animation: progress-shrink linear forwards;
	}

	@keyframes slide-in {
		from {
			opacity: 0;
			transform: translateX(100%);
		}
		to {
			opacity: 1;
			transform: translateX(0);
		}
	}

	@keyframes progress-shrink {
		from {
			width: 100%;
		}
		to {
			width: 0%;
		}
	}
</style>
