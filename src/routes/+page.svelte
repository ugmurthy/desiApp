<script lang="ts">
	import { page } from '$app/state';
	import { navigating } from '$app/stores';
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { Skeleton, Modal } from '$lib/components';
	import { toastStore } from '$lib/stores/toast';

	interface Plan {
		id: string;
		dagTitle: string;
		dagStatus: string;
		createdAt: string;
		updatedAt?: string;
	}

	let { data, form } = $props();

	let plans = $derived((data.plans ?? []) as Plan[]);
	let searchQuery = $state('');
	let filteredPlans = $derived(
		searchQuery.trim() === ''
			? plans
			: plans.filter((p) => (p.dagTitle ?? '').toLowerCase().includes(searchQuery.trim().toLowerCase()))
	);
	let hasMore = $derived(data.hasMore ?? false);
	let query = $derived(data.query);
	let error = $derived(data.error);
	let isNavigating = $derived(!!$navigating);

	const user = $derived(page.data.user as { role: string } | null);
	const isMember = $derived(user != null && user.role !== 'admin');
	const isAdmin = $derived(user != null && user.role === 'admin');

	let goalText = $state('');
	let isSubmitting = $state(false);

	let clarificationDagId = $state<string | null>(null);
	let clarificationQuery = $state<string | null>(null);
	let clarificationResponse = $state('');
	let isClarifying = $state(false);

	let showAdminModal = $state(false);
	let adminGoalText = $state('');
	let adminAgentName = $state('DecomposerV8');
	let adminProvider = $state('');
	let adminModel = $state('');
	let adminTemperature = $state('');
	let adminMaxTokens = $state('');
	let adminSeed = $state('');
	let showAdvanced = $state(false);
	let isAdminSubmitting = $state(false);
	let adminAction = $state<'createPlan' | 'createExecute'>('createExecute');

	function resetAdminForm() {
		adminGoalText = '';
		adminAgentName = 'DecomposerV8';
		adminProvider = '';
		adminModel = '';
		adminTemperature = '';
		adminMaxTokens = '';
		adminSeed = '';
		showAdvanced = false;
	}

	$effect(() => {
		if (form && 'status' in form) {
			if (form.status === 'success') {
				goalText = '';
				clarificationDagId = null;
				clarificationQuery = null;
				clarificationResponse = '';
				showAdminModal = false;
				resetAdminForm();
				toastStore.addToast({ variant: 'success', title: 'Plan created successfully' });
				invalidateAll();
			} else if (form.status === 'clarification_required') {
				showAdminModal = false;
				clarificationDagId = (form as { dagId?: string }).dagId ?? null;
				clarificationQuery = (form as { clarificationQuery?: string }).clarificationQuery ?? null;
				clarificationResponse = '';
			}
		}
		if (form && 'error' in form) {
			toastStore.addToast({ variant: 'error', title: (form as { error?: string }).error ?? 'An error occurred' });
		}
	});

	function handleKeydown(e: KeyboardEvent) {
		if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
			const form = (e.target as HTMLElement)?.closest('form');
			if (form) form.requestSubmit();
		}
	}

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

	function formatDate(dateStr: string): string {
		try {
			return new Date(dateStr).toLocaleDateString('en-US', {
				year: 'numeric',
				month: 'short',
				day: 'numeric'
			});
		} catch {
			return dateStr;
		}
	}

	function buildUrl(params: Record<string, string | number | undefined>): string {
		const sp = new URLSearchParams();
		for (const [key, value] of Object.entries(params)) {
			if (value !== undefined && value !== '' && value !== 'all') {
				sp.set(key, String(value));
			}
		}
		const qs = sp.toString();
		return qs ? `/?${qs}` : '/';
	}

	const STATUSES = ['all', 'pending', 'active', 'paused', 'completed', 'failed', 'cancelled'] as const;

	let activeStatus = $derived(query.status ?? 'all');

	function statusFilterUrl(status: string): string {
		return buildUrl({
			status: status === 'all' ? undefined : status,
			createdAfter: query.createdAfter,
			createdBefore: query.createdBefore,
			limit: query.limit !== 20 ? query.limit : undefined,
			offset: undefined
		});
	}

	let prevUrl = $derived(
		query.offset > 0
			? buildUrl({
					status: query.status,
					createdAfter: query.createdAfter,
					createdBefore: query.createdBefore,
					limit: query.limit !== 20 ? query.limit : undefined,
					offset: Math.max(0, query.offset - query.limit)
				})
			: null
	);

	let nextUrl = $derived(
		hasMore
			? buildUrl({
					status: query.status,
					createdAfter: query.createdAfter,
					createdBefore: query.createdBefore,
					limit: query.limit !== 20 ? query.limit : undefined,
					offset: query.offset + query.limit
				})
			: null
	);

	let dateFrom = $state('');
	let dateTo = $state('');

	$effect(() => {
		dateFrom = query.createdAfter ?? '';
		dateTo = query.createdBefore ?? '';
	});

	function applyDateFilter() {
		const url = buildUrl({
			status: query.status,
			createdAfter: dateFrom || undefined,
			createdBefore: dateTo || undefined,
			limit: query.limit !== 20 ? query.limit : undefined,
			offset: undefined
		});
		window.location.href = url;
	}

	function clearDateFilter() {
		dateFrom = '';
		dateTo = '';
		const url = buildUrl({
			status: query.status,
			limit: query.limit !== 20 ? query.limit : undefined,
			offset: undefined
		});
		window.location.href = url;
	}
</script>

<section class="mx-auto max-w-5xl px-6 py-8" class:pb-24={isMember}>
	<div class="mb-6 flex items-center justify-between">
		<h1 class="text-2xl font-bold" style="color: var(--color-text);">My Plans</h1>
		{#if isAdmin}
			<button
				onclick={() => { showAdminModal = true; }}
				class="rounded-lg px-4 py-2 text-sm font-medium"
				style="background-color: var(--color-primary); color: #ffffff;"
			>
				+ New Plan
			</button>
		{/if}
	</div>

	{#if error}
		<div class="mb-4 rounded-lg p-4" style="background-color: rgba(239, 68, 68, 0.1); color: #dc2626;">
			{error}
		</div>
	{/if}

	<!-- Status Filter Tabs -->
	<div class="mb-4 flex flex-wrap gap-1 rounded-lg p-1" style="background-color: var(--color-bg-secondary);">
		{#each STATUSES as status}
			<a
				href={statusFilterUrl(status)}
				class="rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors"
				style="
					background-color: {activeStatus === status ? 'var(--color-primary)' : 'transparent'};
					color: {activeStatus === status ? '#ffffff' : 'var(--color-text-secondary)'};
				"
			>
				{status}
			</a>
		{/each}
	</div>

	<!-- Date Range Filter -->
	<div class="mb-6 flex flex-wrap items-end gap-3">
		<div class="flex flex-col gap-1">
			<label for="date-from" class="text-xs font-medium" style="color: var(--color-text-secondary);">From</label>
			<input
				id="date-from"
				type="date"
				bind:value={dateFrom}
				class="rounded-lg border px-3 py-1.5 text-sm"
				style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
			/>
		</div>
		<div class="flex flex-col gap-1">
			<label for="date-to" class="text-xs font-medium" style="color: var(--color-text-secondary);">To</label>
			<input
				id="date-to"
				type="date"
				bind:value={dateTo}
				class="rounded-lg border px-3 py-1.5 text-sm"
				style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
			/>
		</div>
		<button
			onclick={applyDateFilter}
			class="rounded-lg px-4 py-1.5 text-sm font-medium"
			style="background-color: var(--color-primary); color: #ffffff;"
		>
			Apply
		</button>
		{#if query.createdAfter || query.createdBefore}
			<button
				onclick={clearDateFilter}
				class="rounded-lg border px-4 py-1.5 text-sm font-medium"
				style="border-color: var(--color-border); color: var(--color-text-secondary);"
			>
				Clear
			</button>
		{/if}
	</div>

	<!-- Search Input -->
	<div class="relative mb-4">
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width="16"
			height="16"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			class="absolute left-3 top-1/2 -translate-y-1/2"
			style="color: var(--color-text-secondary);"
		>
			<circle cx="11" cy="11" r="8" />
			<line x1="21" y1="21" x2="16.65" y2="16.65" />
		</svg>
		<input
			type="text"
			placeholder="Search by title..."
			bind:value={searchQuery}
			class="w-full rounded-lg border py-2 pl-9 pr-3 text-sm"
			style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
		/>
	</div>

	<!-- Plans List -->
	{#if isNavigating}
		<div class="space-y-3">
			{#each Array(5) as _}
				<Skeleton variant="card" height="4.5rem" />
			{/each}
		</div>
	{:else if filteredPlans.length === 0 && !error}
		<div class="flex flex-col items-center justify-center rounded-lg border py-16" style="border-color: var(--color-border);">
			<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="color: var(--color-text-secondary); opacity: 0.5;">
				<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
			</svg>
			{#if searchQuery.trim() && plans.length > 0}
				<p class="mt-4 text-lg font-medium" style="color: var(--color-text-secondary);">No matching plans</p>
				<p class="mt-1 text-sm" style="color: var(--color-text-secondary); opacity: 0.7;">Try a different search term.</p>
			{:else}
				<p class="mt-4 text-lg font-medium" style="color: var(--color-text-secondary);">No plans found</p>
				<p class="mt-1 text-sm" style="color: var(--color-text-secondary); opacity: 0.7;">Create a plan to get started.</p>
			{/if}
		</div>
	{:else}
		<div class="space-y-2">
			{#each filteredPlans as plan}
				<a
					href="/plans/{plan.id}"
					class="flex items-center justify-between rounded-lg border p-4 transition-colors hover:shadow-sm"
					style="border-color: var(--color-border); background-color: var(--color-bg);"
				>
					<div class="flex flex-col gap-1">
						<span class="font-medium" style="color: var(--color-text);">
							{plan.dagTitle || 'Untitled Plan'}
						</span>
						<span class="text-xs" style="color: var(--color-text-secondary);">
							Created {formatDate(plan.createdAt)}
						</span>
					</div>
					<span
						class="rounded-full px-3 py-1 text-xs font-medium capitalize"
						style="
							background-color: {getStatusColor(plan.dagStatus).bg};
							color: {getStatusColor(plan.dagStatus).text};
						"
					>
						{plan.dagStatus ?? 'unknown'}
					</span>
				</a>
			{/each}
		</div>

		<!-- Pagination -->
		{#if prevUrl || nextUrl}
			<div class="mt-6 flex items-center justify-between">
				{#if prevUrl}
					<a
						href={prevUrl}
						class="rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
						style="border-color: var(--color-border); color: var(--color-text);"
					>
						&larr; Previous
					</a>
				{:else}
					<div></div>
				{/if}
				{#if nextUrl}
					<a
						href={nextUrl}
						class="rounded-lg border px-4 py-2 text-sm font-medium transition-colors"
						style="border-color: var(--color-border); color: var(--color-text);"
					>
						Next &rarr;
					</a>
				{/if}
			</div>
		{/if}
	{/if}

	<!-- Clarification Panel (shown for all users when clarification is needed) -->
	{#if clarificationDagId && clarificationQuery}
		<div class="mt-6 rounded-lg border p-4" style="border-color: var(--color-primary); background-color: rgba(99, 102, 241, 0.05);">
			<p class="mb-2 text-sm font-semibold" style="color: var(--color-primary);">Clarification Needed</p>
			<p class="mb-3 text-sm" style="color: var(--color-text);">{clarificationQuery}</p>
			<form
				method="POST"
				action="?/resumeClarification"
				use:enhance={() => {
					isClarifying = true;
					return async ({ update }) => {
						isClarifying = false;
						await update();
					};
				}}
			>
				<input type="hidden" name="dagId" value={clarificationDagId} />
				<div class="flex gap-2">
					<input
						type="text"
						name="userResponse"
						bind:value={clarificationResponse}
						placeholder="Type your response..."
						class="flex-1 rounded-lg border px-3 py-2 text-sm"
						style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
						disabled={isClarifying}
					/>
					<button
						type="submit"
						disabled={isClarifying || !clarificationResponse.trim()}
						class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
						style="background-color: var(--color-primary); color: #ffffff;"
					>
						{#if isClarifying}
							<svg class="inline h-4 w-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg>
						{:else}
							Send
						{/if}
					</button>
				</div>
			</form>
		</div>
	{/if}
</section>

<!-- Member Chat-like Input (sticky bottom) -->
{#if isMember}
	<div class="fixed bottom-0 left-0 right-0 z-50 border-t" style="background-color: var(--color-bg); border-color: var(--color-border);">
		<div class="mx-auto max-w-5xl px-6 py-3">
			<form
				method="POST"
				action="?/createExecute"
				use:enhance={() => {
					isSubmitting = true;
					return async ({ update }) => {
						isSubmitting = false;
						await update();
					};
				}}
			>
				<input type="hidden" name="agentName" value="DecomposerV8" />
				<div class="flex gap-2">
					<textarea
						name="goalText"
						bind:value={goalText}
						placeholder="Describe your plan goal..."
						rows="2"
						onkeydown={handleKeydown}
						disabled={isSubmitting}
						class="flex-1 resize-none rounded-lg border px-3 py-2 text-sm"
						style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
					></textarea>
					<button
						type="submit"
						disabled={isSubmitting || !goalText.trim()}
						class="self-end rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
						style="background-color: var(--color-primary); color: #ffffff;"
					>
						{#if isSubmitting}
							<svg class="inline h-4 w-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg>
						{:else}
							<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
						{/if}
					</button>
				</div>
			</form>
		</div>
	</div>
{/if}

<!-- Admin New Plan Modal -->
{#if isAdmin}
	<Modal bind:open={showAdminModal} size="lg" onclose={() => resetAdminForm()}>
		{#snippet header()}
			<h2 class="text-lg font-bold" style="color: var(--color-text);">New Plan</h2>
		{/snippet}

		<form
			id="admin-plan-form"
			method="POST"
			action="?/{adminAction}"
			use:enhance={() => {
				isAdminSubmitting = true;
				return async ({ update }) => {
					isAdminSubmitting = false;
					await update();
				};
			}}
		>
			<div class="space-y-4">
				<div>
					<label for="admin-goal" class="mb-1 block text-sm font-medium" style="color: var(--color-text);">Goal</label>
					<textarea
						id="admin-goal"
						name="goalText"
						bind:value={adminGoalText}
						placeholder="Describe what you want to accomplish..."
						rows="3"
						required
						class="w-full resize-none rounded-lg border px-3 py-2 text-sm"
						style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
					></textarea>
				</div>

				<div>
					<label for="admin-agent" class="mb-1 block text-sm font-medium" style="color: var(--color-text);">Agent</label>
					<select
						id="admin-agent"
						name="agentName"
						bind:value={adminAgentName}
						required
						class="w-full rounded-lg border px-3 py-2 text-sm"
						style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
					>
						<option value="DecomposerV8">DecomposerV8</option>
					</select>
				</div>

				<div>
					<button
						type="button"
						onclick={() => { showAdvanced = !showAdvanced; }}
						class="flex items-center gap-1 text-sm font-medium"
						style="color: var(--color-primary);"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							class="transition-transform"
							style="transform: rotate({showAdvanced ? '90deg' : '0deg'});"
						>
							<polyline points="9 18 15 12 9 6" />
						</svg>
						Advanced Settings
					</button>

					{#if showAdvanced}
						<div class="mt-3 space-y-3 rounded-lg border p-3" style="border-color: var(--color-border);">
							<div>
								<label for="admin-provider" class="mb-1 block text-xs font-medium" style="color: var(--color-text-secondary);">Provider</label>
								<select
									id="admin-provider"
									name="provider"
									bind:value={adminProvider}
									class="w-full rounded-lg border px-3 py-1.5 text-sm"
									style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
								>
									<option value="">Default</option>
									<option value="openai">OpenAI</option>
									<option value="openrouter">OpenRouter</option>
									<option value="ollama">Ollama</option>
								</select>
							</div>
							<div>
								<label for="admin-model" class="mb-1 block text-xs font-medium" style="color: var(--color-text-secondary);">Model</label>
								<input
									id="admin-model"
									type="text"
									name="model"
									bind:value={adminModel}
									placeholder="e.g. gpt-4"
									class="w-full rounded-lg border px-3 py-1.5 text-sm"
									style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
								/>
							</div>
							<div class="grid grid-cols-3 gap-3">
								<div>
									<label for="admin-temp" class="mb-1 block text-xs font-medium" style="color: var(--color-text-secondary);">Temperature</label>
									<input
										id="admin-temp"
										type="number"
										name="temperature"
										bind:value={adminTemperature}
										min="0"
										max="2"
										step="0.1"
										placeholder="0.7"
										class="w-full rounded-lg border px-3 py-1.5 text-sm"
										style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
									/>
								</div>
								<div>
									<label for="admin-tokens" class="mb-1 block text-xs font-medium" style="color: var(--color-text-secondary);">Max Tokens</label>
									<input
										id="admin-tokens"
										type="number"
										name="maxTokens"
										bind:value={adminMaxTokens}
										min="1"
										placeholder="4096"
										class="w-full rounded-lg border px-3 py-1.5 text-sm"
										style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
									/>
								</div>
								<div>
									<label for="admin-seed" class="mb-1 block text-xs font-medium" style="color: var(--color-text-secondary);">Seed</label>
									<input
										id="admin-seed"
										type="number"
										name="seed"
										bind:value={adminSeed}
										placeholder="Optional"
										class="w-full rounded-lg border px-3 py-1.5 text-sm"
										style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
									/>
								</div>
							</div>
						</div>
					{/if}
				</div>
			</div>
		</form>

		{#snippet footer()}
			<div class="flex justify-end gap-2">
				<button
					type="submit"
					form="admin-plan-form"
					disabled={isAdminSubmitting || !adminGoalText.trim()}
					onclick={() => { adminAction = 'createPlan'; }}
					class="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
					style="border-color: var(--color-border); color: var(--color-text);"
				>
					{#if isAdminSubmitting && adminAction === 'createPlan'}
						<svg class="mr-1 inline h-4 w-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg>
					{/if}
					Create Plan
				</button>
				<button
					type="submit"
					form="admin-plan-form"
					disabled={isAdminSubmitting || !adminGoalText.trim()}
					onclick={() => { adminAction = 'createExecute'; }}
					class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
					style="background-color: var(--color-primary); color: #ffffff;"
				>
					{#if isAdminSubmitting && adminAction === 'createExecute'}
						<svg class="mr-1 inline h-4 w-4 animate-spin" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path></svg>
					{/if}
					Create &amp; Execute
				</button>
			</div>
		{/snippet}
	</Modal>
{/if}
