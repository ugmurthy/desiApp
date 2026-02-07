<script lang="ts">
	import { navigating } from '$app/stores';
	import { Skeleton } from '$lib/components';

	interface Execution {
		id: string;
		status: string;
	}

	interface Plan {
		dagId: string;
		dagTitle: string;
		dagStatus: string;
		executions: Execution[];
	}

	let { data } = $props();

	let plan = $derived(data.plan as Plan | null);
	let error = $derived(data.error as string | null);
	let isNavigating = $derived(!!$navigating);

	const statusColors: Record<string, { bg: string; text: string }> = {
		active: { bg: 'rgba(34, 197, 94, 0.1)', text: '#16a34a' },
		completed: { bg: 'rgba(34, 197, 94, 0.1)', text: '#16a34a' },
		pending: { bg: 'rgba(234, 179, 8, 0.1)', text: '#ca8a04' },
		paused: { bg: 'rgba(234, 179, 8, 0.1)', text: '#ca8a04' },
		failed: { bg: 'rgba(239, 68, 68, 0.1)', text: '#dc2626' },
		cancelled: { bg: 'rgba(239, 68, 68, 0.1)', text: '#dc2626' }
	};

	function getStatusColor(status: string) {
		return statusColors[status?.toLowerCase()] ?? { bg: 'rgba(148, 163, 184, 0.1)', text: '#64748b' };
	}
</script>

<section class="mx-auto max-w-5xl px-6 py-8">
	<!-- Back Button -->
	<a
		href="/"
		class="mb-6 inline-flex items-center gap-2 text-sm font-medium transition-colors"
		style="color: var(--color-text-secondary);"
	>
		<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
			<line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />
		</svg>
		Back to Plans
	</a>

	{#if isNavigating}
		<div class="space-y-4">
			<Skeleton variant="text" width="40%" height="2rem" />
			<Skeleton variant="card" height="10rem" />
			<Skeleton variant="card" height="8rem" />
		</div>
	{:else if error}
		<div class="rounded-lg p-4" style="background-color: rgba(239, 68, 68, 0.1); color: #dc2626;">
			{error}
		</div>
	{:else if plan}
		<!-- Plan Header -->
		<div class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
			<h1 class="text-2xl font-bold" style="color: var(--color-text);">
				{plan.dagTitle}
			</h1>
			<span
				class="w-fit rounded-full px-3 py-1 text-xs font-medium capitalize"
				style="
					background-color: {getStatusColor(plan.dagStatus).bg};
					color: {getStatusColor(plan.dagStatus).text};
				"
			>
				{plan.dagStatus}
			</span>
		</div>

		<!-- Plan Details -->
		<div class="mb-6 rounded-lg border p-5" style="border-color: var(--color-border); background-color: var(--color-bg);">
			<h2 class="mb-3 text-sm font-semibold uppercase tracking-wide" style="color: var(--color-text-secondary);">
				Details
			</h2>
			<dl class="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<div>
					<dt class="text-xs font-medium" style="color: var(--color-text-secondary);">Plan ID</dt>
					<dd class="mt-0.5 font-mono text-sm" style="color: var(--color-text);">{plan.dagId}</dd>
				</div>
				<div>
					<dt class="text-xs font-medium" style="color: var(--color-text-secondary);">Status</dt>
					<dd class="mt-0.5 text-sm capitalize" style="color: var(--color-text);">{plan.dagStatus}</dd>
				</div>
			</dl>
		</div>

		<!-- Execution History -->
		<div class="rounded-lg border p-5" style="border-color: var(--color-border); background-color: var(--color-bg);">
			<h2 class="mb-3 text-sm font-semibold uppercase tracking-wide" style="color: var(--color-text-secondary);">
				Execution History
			</h2>

			{#if plan.executions.length === 0}
				<div class="flex flex-col items-center justify-center py-10">
					<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--color-text-secondary); opacity: 0.5;">
						<circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
					</svg>
					<p class="mt-3 text-sm" style="color: var(--color-text-secondary);">No executions yet</p>
				</div>
			{:else}
				<div class="space-y-2">
					{#each plan.executions as execution}
						<div
							class="flex items-center justify-between rounded-lg border px-4 py-3"
							style="border-color: var(--color-border);"
						>
							<span class="font-mono text-sm" style="color: var(--color-text);">
								{execution.id}
							</span>
							<span
								class="rounded-full px-3 py-1 text-xs font-medium capitalize"
								style="
									background-color: {getStatusColor(execution.status).bg};
									color: {getStatusColor(execution.status).text};
								"
							>
								{execution.status ?? 'unknown'}
							</span>
						</div>
					{/each}
				</div>
			{/if}
		</div>
	{/if}
</section>
