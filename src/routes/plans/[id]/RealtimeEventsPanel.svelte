<script lang="ts">
	import { parseSSEEvents } from '$lib/utils/plan-metadata.svelte';

	interface Props {
		executionId: string | null;
	}

	let { executionId }: Props = $props();

	let realtimeStatus = $state<'idle' | 'connecting' | 'open' | 'error' | 'closed'>('idle');
	let realtimeEvents = $state<
		{
			id: number;
			timestamp: string;
			type: string;
			data: string;
		}[]
	>([]);
	let abortController: AbortController | null = null;

	const realtimeStatusColors: Record<
		string,
		{ bg: string; text: string; label: string }
	> = {
		idle: { bg: 'rgba(148, 163, 184, 0.1)', text: '#64748b', label: 'Idle' },
		connecting: { bg: 'rgba(234, 179, 8, 0.1)', text: '#ca8a04', label: 'Connecting' },
		open: { bg: 'rgba(34, 197, 94, 0.1)', text: '#16a34a', label: 'Live' },
		error: { bg: 'rgba(239, 68, 68, 0.1)', text: '#dc2626', label: 'Error' },
		closed: { bg: 'rgba(148, 163, 184, 0.1)', text: '#64748b', label: 'Closed' },
	};

	function getRealtimeStatusBadge(status: string) {
		return (
			realtimeStatusColors[status] ??
			realtimeStatusColors.idle ?? {
				bg: 'rgba(148, 163, 184, 0.1)',
				text: '#64748b',
				label: 'Idle',
			}
		);
	}

	const realtimeBadge = $derived.by(() => getRealtimeStatusBadge(realtimeStatus));

	$effect(() => {
		if (typeof window === 'undefined') return;
		if (!executionId) {
			realtimeStatus = 'idle';
			realtimeEvents = [];
			if (abortController) {
				abortController.abort();
				abortController = null;
			}
			return;
		}

		if (abortController) {
			abortController.abort();
			abortController = null;
		}

		const controller = new AbortController();
		abortController = controller;

		realtimeStatus = 'connecting';
		const url = `/api/v2/executions/${executionId}/events`;

		(async () => {
			try {
				const res = await fetch(url, {
					signal: controller.signal,
				});

				if (!res.ok || !res.body) {
					realtimeStatus = 'error';
					return;
				}

				realtimeStatus = 'open';
				const reader = res.body.getReader();
				const decoder = new TextDecoder();
				let sseBuffer = '';

				while (true) {
					const { done, value } = await reader.read();
					if (done) break;

					const chunk = decoder.decode(value, { stream: true });
					const { events, remaining } = parseSSEEvents(chunk, sseBuffer);
					sseBuffer = remaining;

					for (const evt of events) {
						let formatted = evt.data;
						try {
							const parsed = JSON.parse(evt.data);
							formatted = JSON.stringify(parsed, null, 2);
						} catch {
							formatted = evt.data;
						}

						realtimeEvents = [
							{
								id: realtimeEvents.length + 1,
								timestamp: new Date().toLocaleTimeString(),
								type: evt.type,
								data: formatted,
							},
							...realtimeEvents,
						].slice(0, 50);
					}
				}

				realtimeStatus = 'closed';
			} catch (err) {
				if (err instanceof DOMException && err.name === 'AbortError') {
					realtimeStatus = 'closed';
				} else {
					realtimeStatus = 'error';
				}
			}
		})();

		return () => {
			controller.abort();
			realtimeStatus = 'closed';
			if (abortController === controller) {
				abortController = null;
			}
		};
	});
</script>

<div
	class="mb-6 rounded-lg border p-5"
	style="border-color: var(--color-border); background-color: var(--color-bg);"
>
	<div class="mb-3 flex flex-wrap items-center justify-between gap-2">
		<h2
			class="text-sm font-semibold uppercase tracking-wide"
			style="color: var(--color-text-secondary);"
		>
			Realtime Progress
		</h2>
		<span
			class="rounded-full px-3 py-1 text-xs font-medium"
			style="background-color: {realtimeBadge.bg}; color: {realtimeBadge.text};"
		>
			{realtimeBadge.label}
		</span>
	</div>
	{#if executionId}
		<p class="mb-3 text-xs" style="color: var(--color-text-secondary);">
			Execution ID: <span class="font-mono">{executionId}</span>
		</p>
		{#if realtimeEvents.length === 0}
			<p class="text-sm italic" style="color: var(--color-text-secondary);">
				Waiting for events...
			</p>
		{:else}
			<div class="space-y-2">
				{#each realtimeEvents as event}
					<div
						class="rounded-lg border px-4 py-3"
						style="border-color: var(--color-border);"
					>
						<div
							class="mb-2 flex items-center justify-between text-xs"
							style="color: var(--color-text-secondary);"
						>
							<span>{event.timestamp}</span>
							<span class="font-mono uppercase">{event.type}</span>
						</div>
						<pre
							class="overflow-x-auto text-xs leading-relaxed"
							style="color: var(--color-text);"
						>{event.data}</pre>
					</div>
				{/each}
			</div>
		{/if}
	{:else}
		<p class="text-sm italic" style="color: var(--color-text-secondary);">
			Execute the plan to stream progress updates.
		</p>
	{/if}
</div>
