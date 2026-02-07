<script lang="ts">
	import { page } from '$app/state';
	import { navigating } from '$app/stores';
	import { enhance } from '$app/forms';
	import { invalidateAll, goto } from '$app/navigation';
	import { Skeleton, Modal } from '$lib/components';
	import { toastStore } from '$lib/stores/toast';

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

	let { data, form } = $props();

	let plan = $derived(data.plan as Plan | null);
	let error = $derived(data.error as string | null);
	let isNavigating = $derived(!!$navigating);

	const user = $derived(page.data.user as { role: string } | null);
	const isAdmin = $derived(user != null && user.role === 'admin');

	let isExecuting = $state(false);
	let isDeleting = $state(false);
	let showDeleteConfirm = $state(false);
	let showExecuteModal = $state(false);
	let execProvider = $state('');
	let execModel = $state('');

	const hasExecutions = $derived((plan?.executions?.length ?? 0) > 0);

	$effect(() => {
		if (form && 'status' in form) {
			if (form.status === 'executed') {
				const execId = (form as { executionId?: string }).executionId;
				toastStore.addToast({
					variant: 'success',
					title: `Plan executed${execId ? ` (ID: ${execId})` : ''}`
				});
				showExecuteModal = false;
				execProvider = '';
				execModel = '';
				invalidateAll();
			} else if (form.status === 'deleted') {
				toastStore.addToast({ variant: 'success', title: 'Plan deleted successfully' });
				goto('/');
			}
		}
		if (form && 'error' in form) {
			toastStore.addToast({
				variant: 'error',
				title: (form as { error?: string }).error ?? 'An error occurred'
			});
		}
	});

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
			<div class="flex items-center gap-3">
				<h1 class="text-2xl font-bold" style="color: var(--color-text);">
					{plan.dagTitle}
				</h1>
				<span
					class="rounded-full px-3 py-1 text-xs font-medium capitalize"
					style="
						background-color: {getStatusColor(plan.dagStatus).bg};
						color: {getStatusColor(plan.dagStatus).text};
					"
				>
					{plan.dagStatus}
				</span>
			</div>
			<div class="flex gap-2">
				<!-- Execute Button -->
				{#if isAdmin}
					<button
						onclick={() => { showExecuteModal = true; }}
						class="rounded-lg px-4 py-2 text-sm font-medium"
						style="background-color: var(--color-primary); color: #ffffff;"
					>
						Execute
					</button>
				{:else}
					<form
						method="POST"
						action="?/execute"
						use:enhance={() => {
							isExecuting = true;
							return async ({ update }) => {
								isExecuting = false;
								await update();
							};
						}}
					>
						<button
							type="submit"
							disabled={isExecuting}
							class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
							style="background-color: var(--color-primary); color: #ffffff;"
						>
							{#if isExecuting}
								<svg class="mr-1 inline h-4 w-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg>
							{/if}
							Execute
						</button>
					</form>
				{/if}

				<!-- Delete Button -->
				{#if hasExecutions}
					<button
						disabled
						title="Cannot delete a plan with executions"
						class="rounded-lg border px-4 py-2 text-sm font-medium opacity-50"
						style="border-color: var(--color-border); color: #dc2626;"
					>
						Delete
					</button>
				{:else}
					<button
						onclick={() => { showDeleteConfirm = true; }}
						class="rounded-lg border px-4 py-2 text-sm font-medium"
						style="border-color: var(--color-border); color: #dc2626;"
					>
						Delete
					</button>
				{/if}
			</div>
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

<!-- Admin Execute Modal -->
{#if isAdmin}
	<Modal bind:open={showExecuteModal} size="sm">
		{#snippet header()}
			<h2 class="text-lg font-bold" style="color: var(--color-text);">Execute Plan</h2>
		{/snippet}

		<form
			id="execute-form"
			method="POST"
			action="?/execute"
			use:enhance={() => {
				isExecuting = true;
				return async ({ update }) => {
					isExecuting = false;
					await update();
				};
			}}
		>
			<div class="space-y-3">
				<div>
					<label for="exec-provider" class="mb-1 block text-sm font-medium" style="color: var(--color-text);">Provider (optional)</label>
					<select
						id="exec-provider"
						name="provider"
						bind:value={execProvider}
						class="w-full rounded-lg border px-3 py-2 text-sm"
						style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
					>
						<option value="">Default</option>
						<option value="openai">OpenAI</option>
						<option value="openrouter">OpenRouter</option>
						<option value="ollama">Ollama</option>
					</select>
				</div>
				<div>
					<label for="exec-model" class="mb-1 block text-sm font-medium" style="color: var(--color-text);">Model (optional)</label>
					<input
						id="exec-model"
						type="text"
						name="model"
						bind:value={execModel}
						placeholder="e.g. gpt-4"
						class="w-full rounded-lg border px-3 py-2 text-sm"
						style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
					/>
				</div>
			</div>
		</form>

		{#snippet footer()}
			<div class="flex justify-end gap-2">
				<button
					onclick={() => { showExecuteModal = false; }}
					class="rounded-lg border px-4 py-2 text-sm font-medium"
					style="border-color: var(--color-border); color: var(--color-text);"
				>
					Cancel
				</button>
				<button
					type="submit"
					form="execute-form"
					disabled={isExecuting}
					class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
					style="background-color: var(--color-primary); color: #ffffff;"
				>
					{#if isExecuting}
						<svg class="mr-1 inline h-4 w-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg>
					{/if}
					Execute
				</button>
			</div>
		{/snippet}
	</Modal>
{/if}

<!-- Delete Confirmation Modal -->
<Modal bind:open={showDeleteConfirm} size="sm">
	{#snippet header()}
		<h2 class="text-lg font-bold" style="color: var(--color-text);">Delete Plan</h2>
	{/snippet}

	<p class="text-sm" style="color: var(--color-text-secondary);">
		Are you sure you want to delete this plan? This action cannot be undone.
	</p>

	{#snippet footer()}
		<div class="flex justify-end gap-2">
			<button
				onclick={() => { showDeleteConfirm = false; }}
				class="rounded-lg border px-4 py-2 text-sm font-medium"
				style="border-color: var(--color-border); color: var(--color-text);"
			>
				Cancel
			</button>
			<form
				method="POST"
				action="?/delete"
				use:enhance={() => {
					isDeleting = true;
					return async ({ update }) => {
						isDeleting = false;
						await update();
					};
				}}
			>
				<button
					type="submit"
					disabled={isDeleting}
					class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
					style="background-color: #dc2626; color: #ffffff;"
				>
					{#if isDeleting}
						<svg class="mr-1 inline h-4 w-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg>
					{/if}
					Delete
				</button>
			</form>
		</div>
	{/snippet}
</Modal>
