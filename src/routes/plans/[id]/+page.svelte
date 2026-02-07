<script lang="ts">
  import { page } from "$app/state";
  import { navigating } from "$app/stores";
  import { enhance } from "$app/forms";
  import { invalidateAll, goto } from "$app/navigation";
  import { Skeleton, Modal, Tabs } from "$lib/components";
  import { toastStore } from "$lib/stores/toast";
  import { Marked } from "marked";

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
  let dagDetails = $derived(data.dagDetails as Record<string, unknown> | null);
  let error = $derived(data.error as string | null);
  let isNavigating = $derived(!!$navigating);

  const user = $derived(page.data.user as { role: string } | null);
  const isAdmin = $derived(user != null && user.role === "admin");

  let isExecuting = $state(false);
  let isDeleting = $state(false);
  let showDeleteConfirm = $state(false);
  let showExecuteModal = $state(false);
  let execProvider = $state("");
  let execModel = $state("");
  let dagDetailsOpen = $state(false);

  const hasExecutions = $derived((plan?.executions?.length ?? 0) > 0);

  const metadata = $derived(
    (dagDetails?.metadata ?? null) as Record<string, unknown> | null,
  );

  const marked = new Marked();

  const goalHtml = $derived.by(() => {
    const goal = metadata?.goalText;
    if (typeof goal !== "string" || !goal) return "";
    return marked.parse(goal, { async: false }) as string;
  });

  const entities = $derived(
    (Array.isArray(metadata?.result.entities)
      ? metadata.result.entities
      : []) as Record<string, unknown>[],
  );

  const subTasks = $derived(
    (Array.isArray(metadata?.result.sub_tasks)
      ? metadata.result.sub_tasks
      : []) as Record<string, unknown>[],
  );

  const synthesisPlan = $derived(
    (metadata?.result.synthesis_plan ?? null) as
      | Record<string, unknown>
      | string
      | null,
  );

  const validation = $derived(
    (metadata?.result.validation ?? null) as Record<string, unknown> | null,
  );

  const clarificationQuery = $derived(
    (metadata?.result.clarification_query ?? null) as
      | string
      | Record<string, unknown>
      | null,
  );

  interface UsageStats {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  }

  interface GenerationStats {
    latency?: number;
    model?: string;
    generation_time?: number;
    total_cost?: number;
  }
  interface PlanningAttempts {
    attempt?: number;
    generationStats: GenerationStats;
    usage?: UsageStats;
  }

  const usage = $derived(
    (metadata?.planningTotalUsage ?? null) as UsageStats | null,
  );

  const planningAttempts = $derived(
    (Array.isArray(metadata?.planningAttempts)
      ? metadata.planningAttempts
      : []) as PlanningAttempts[],
  );

  const costUsd = $derived((metadata?.costUsd ?? null) as number | null);
  const totalCost = $derived(
    (parseFloat(metadata?.planningTotalCostUsd) ?? null) as number | null,
  );

  $effect(() => {
    if (form && "status" in form) {
      if (form.status === "executed") {
        const execId = (form as { executionId?: string }).executionId;
        toastStore.addToast({
          variant: "success",
          title: `Plan executed${execId ? ` (ID: ${execId})` : ""}`,
        });
        showExecuteModal = false;
        execProvider = "";
        execModel = "";
        invalidateAll();
      } else if (form.status === "deleted") {
        toastStore.addToast({
          variant: "success",
          title: "Plan deleted successfully",
        });
        goto("/");
      }
    }
    if (form && "error" in form) {
      toastStore.addToast({
        variant: "error",
        title: (form as { error?: string }).error ?? "An error occurred",
      });
    }
  });

  const statusColors: Record<string, { bg: string; text: string }> = {
    active: { bg: "rgba(34, 197, 94, 0.1)", text: "#16a34a" },
    completed: { bg: "rgba(34, 197, 94, 0.1)", text: "#16a34a" },
    pending: { bg: "rgba(234, 179, 8, 0.1)", text: "#ca8a04" },
    paused: { bg: "rgba(234, 179, 8, 0.1)", text: "#ca8a04" },
    failed: { bg: "rgba(239, 68, 68, 0.1)", text: "#dc2626" },
    cancelled: { bg: "rgba(239, 68, 68, 0.1)", text: "#dc2626" },
  };

  function getStatusColor(status: string) {
    return (
      statusColors[status?.toLowerCase()] ?? {
        bg: "rgba(148, 163, 184, 0.1)",
        text: "#64748b",
      }
    );
  }
</script>

<section class="mx-auto max-w-5xl px-6 py-8">
  <!-- Back Button -->
  <a
    href="/"
    class="mb-6 inline-flex items-center gap-2 text-sm font-medium transition-colors"
    style="color: var(--color-text-secondary);"
  >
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
    >
      <line x1="19" y1="12" x2="5" y2="12" /><polyline
        points="12 19 5 12 12 5"
      />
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
    <div
      class="rounded-lg p-4"
      style="background-color: rgba(239, 68, 68, 0.1); color: #dc2626;"
    >
      {error}
    </div>
  {:else if plan}
    <!-- Plan Header -->
    <div
      class="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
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
            onclick={() => {
              showExecuteModal = true;
            }}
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
                <svg
                  class="mr-1 inline h-4 w-4 animate-spin"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                  ><circle
                    class="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    stroke-width="4"
                  ></circle><path
                    class="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                  ></path></svg
                >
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
            onclick={() => {
              showDeleteConfirm = true;
            }}
            class="rounded-lg border px-4 py-2 text-sm font-medium"
            style="border-color: var(--color-border); color: #dc2626;"
          >
            Delete
          </button>
        {/if}
      </div>
    </div>

    <!-- Plan Details -->
    <div
      class="mb-6 rounded-lg border p-5"
      style="border-color: var(--color-border); background-color: var(--color-bg);"
    >
      <h2
        class="mb-3 text-sm font-semibold uppercase tracking-wide"
        style="color: var(--color-text-secondary);"
      >
        Details
      </h2>
      <dl class="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <dt
            class="text-xs font-medium"
            style="color: var(--color-text-secondary);"
          >
            Plan ID
          </dt>
          <dd
            class="mt-0.5 font-mono text-sm"
            style="color: var(--color-text);"
          >
            {plan.dagId}
          </dd>
        </div>
        <div>
          <dt
            class="text-xs font-medium"
            style="color: var(--color-text-secondary);"
          >
            Status
          </dt>
          <dd
            class="mt-0.5 text-sm capitalize"
            style="color: var(--color-text);"
          >
            {plan.dagStatus}
          </dd>
        </div>
      </dl>
    </div>

    <!-- Metadata Tabs -->
    {#if metadata}
      <div
        class="mb-6 rounded-lg border p-5"
        style="border-color: var(--color-border); background-color: var(--color-bg);"
      >
        <Tabs
          tabs={[
            { id: "goal", label: "Goal", content: goalTab },
            { id: "entities", label: "Entities", content: entitiesTab },
            { id: "tasks", label: "Tasks", content: tasksTab },
            { id: "other", label: "Other", content: otherTab },
            { id: "stats", label: "Stats", content: statsTab },
          ]}
        />
      </div>
    {/if}

    <!-- DAG Details (raw) -->
    {#if isAdmin && dagDetails}
      <div
        class="mb-6 rounded-lg border"
        style="border-color: var(--color-border); background-color: var(--color-bg);"
      >
        <button
          onclick={() => { dagDetailsOpen = !dagDetailsOpen; }}
          class="flex w-full items-center justify-between p-5 text-left"
        >
          <h2
            class="text-sm font-semibold uppercase tracking-wide"
            style="color: var(--color-text-secondary);"
          >
            DAG Details
          </h2>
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
            class="transition-transform duration-200"
            style="color: var(--color-text-secondary); transform: rotate({dagDetailsOpen ? '180deg' : '0deg'});"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
        {#if dagDetailsOpen}
          <div class="px-5 pb-5">
            <pre
              class="overflow-x-auto rounded-md p-4 text-xs leading-relaxed"
              style="background-color: var(--color-surface, rgba(0,0,0,0.05)); color: var(--color-text);">{JSON.stringify(
                dagDetails,
                null,
                2,
              )}</pre>
          </div>
        {/if}
      </div>
    {/if}

    <!-- Execution History -->
    <div
      class="rounded-lg border p-5"
      style="border-color: var(--color-border); background-color: var(--color-bg);"
    >
      <h2
        class="mb-3 text-sm font-semibold uppercase tracking-wide"
        style="color: var(--color-text-secondary);"
      >
        Execution History
      </h2>

      {#if plan.executions.length === 0}
        <div class="flex flex-col items-center justify-center py-10">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="40"
            height="40"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            style="color: var(--color-text-secondary); opacity: 0.5;"
          >
            <circle cx="12" cy="12" r="10" /><polyline
              points="12 6 12 12 16 14"
            />
          </svg>
          <p class="mt-3 text-sm" style="color: var(--color-text-secondary);">
            No executions yet
          </p>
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
                {execution.status ?? "unknown"}
              </span>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</section>

{#snippet goalTab()}
  {#if goalHtml}
    <div
      class="prose dark:prose-invert max-w-none text-sm"
      style="color: var(--color-text);"
    >
      {@html goalHtml}
    </div>
  {:else}
    <p class="text-sm italic" style="color: var(--color-text-secondary);">
      No goal defined.
    </p>
  {/if}
{/snippet}

{#snippet entitiesTab()}
  {#if entities.length > 0}
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {#each entities as entity, i}
        <div
          class="rounded-lg border p-4"
          style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
        >
          <div class="mb-2 flex items-center gap-2">
            <span
              class="flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold"
              style="background-color: var(--color-primary); color: #ffffff;"
              >{i + 1}</span
            >
            <span
              class="text-sm font-semibold"
              style="color: var(--color-text);"
            >
              {entity.name ?? entity.type ?? `Entity ${i + 1}`}
            </span>
          </div>
          {#if entity.type && entity.name}
            <span
              class="mb-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium"
              style="background-color: rgba(99, 102, 241, 0.1); color: #6366f1;"
              >{entity.type}</span
            >
          {/if}
          {#if entity.description}
            <p
              class="text-xs leading-relaxed"
              style="color: var(--color-text-secondary);"
            >
              {entity.description}
            </p>
          {/if}
          {#each Object.entries(entity).filter(([k]) => !["name", "type", "description"].includes(k)) as [key, value]}
            <div class="mt-1.5">
              <span
                class="text-xs font-medium capitalize"
                style="color: var(--color-text-secondary);">{key}:</span
              >
              <span class="ml-1 text-xs" style="color: var(--color-text);">
                {typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)}
              </span>
            </div>
          {/each}
        </div>
      {/each}
    </div>
  {:else}
    <p class="text-sm italic" style="color: var(--color-text-secondary);">
      No entities found.
    </p>
  {/if}
{/snippet}

{#snippet tasksTab()}
  <div class="space-y-4">
    {#if subTasks.length > 0}
      <div class="space-y-2">
        {#each subTasks as task, i}
          <div
            class="rounded-lg border p-4"
            style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
          >
            <div class="flex items-start gap-3">
              <span
                class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                style="background-color: rgba(34, 197, 94, 0.15); color: #16a34a;"
                >{i + 1}</span
              >
              <div class="min-w-0 flex-1">
                <p
                  class="text-sm font-semibold"
                  style="color: var(--color-text);"
                >
                  {task.title ?? task.name ?? `Sub-task ${i + 1}`}
                </p>
                {#if task.description}
                  <p
                    class="mt-1 text-xs leading-relaxed"
                    style="color: var(--color-text-secondary);"
                  >
                    {task.description}
                  </p>
                {/if}
                {#if task.status}
                  {@const sc = getStatusColor(String(task.status))}
                  <span
                    class="mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-medium capitalize"
                    style="background-color: {sc.bg}; color: {sc.text};"
                    >{task.status}</span
                  >
                {/if}
                {#each Object.entries(task).filter(([k]) => !["title", "name", "description", "status"].includes(k)) as [key, value]}
                  <div class="mt-1">
                    <span
                      class="text-xs font-medium capitalize"
                      style="color: var(--color-text-secondary);">{key}:</span
                    >
                    <span
                      class="ml-1 text-xs"
                      style="color: var(--color-text);"
                    >
                      {typeof value === "object"
                        ? JSON.stringify(value)
                        : String(value)}
                    </span>
                  </div>
                {/each}
              </div>
            </div>
          </div>
        {/each}
      </div>
    {:else}
      <p class="text-sm italic" style="color: var(--color-text-secondary);">
        No sub-tasks defined.
      </p>
    {/if}

    {#if synthesisPlan}
      <div
        class="rounded-lg border p-4"
        style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
      >
        <h3
          class="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide"
          style="color: var(--color-text-secondary);"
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
            ><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path
              d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"
            /></svg
          >
          Synthesis Plan
        </h3>
        {#if typeof synthesisPlan === "string"}
          <p class="text-sm leading-relaxed" style="color: var(--color-text);">
            {synthesisPlan}
          </p>
        {:else}
          <pre
            class="overflow-x-auto text-xs leading-relaxed"
            style="color: var(--color-text);">{JSON.stringify(
              synthesisPlan,
              null,
              2,
            )}</pre>
        {/if}
      </div>
    {/if}
  </div>
{/snippet}

{#snippet otherTab()}
  <div class="space-y-4">
    {#if validation}
      <div
        class="rounded-lg border p-4"
        style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
      >
        <h3
          class="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide"
          style="color: var(--color-text-secondary);"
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
            ><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline
              points="22 4 12 14.01 9 11.01"
            /></svg
          >
          Validation
        </h3>
        <dl class="space-y-2">
          {#each Object.entries(validation) as [key, value]}
            <div class="flex items-start gap-2">
              <dt
                class="shrink-0 text-xs font-medium capitalize"
                style="color: var(--color-text-secondary);"
              >
                {key}:
              </dt>
              <dd class="text-xs" style="color: var(--color-text);">
                {#if typeof value === "boolean"}
                  <span
                    class="inline-block rounded-full px-2 py-0.5 text-xs font-medium"
                    style="background-color: {value
                      ? 'rgba(34, 197, 94, 0.1)'
                      : 'rgba(239, 68, 68, 0.1)'}; color: {value
                      ? '#16a34a'
                      : '#dc2626'};">{value ? "Yes" : "No"}</span
                  >
                {:else if Array.isArray(value) && value.every((v) => typeof v === "string")}
                  <div class="space-y-1">
                    {#each value as item}
                      <p
                        class="rounded px-2 py-1 text-xs leading-relaxed"
                        style="background-color: var(--color-bg); color: var(--color-text);"
                      >
                        {item}
                      </p>
                    {/each}
                  </div>
                {:else if typeof value === "object"}
                  <pre class="overflow-x-auto">{JSON.stringify(
                      value,
                      null,
                      2,
                    )}</pre>
                {:else}
                  {String(value)}
                {/if}
              </dd>
            </div>
          {/each}
        </dl>
      </div>
    {/if}

    {#if clarificationQuery}
      <div
        class="rounded-lg border p-4"
        style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
      >
        <h3
          class="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide"
          style="color: var(--color-text-secondary);"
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
            ><circle cx="12" cy="12" r="10" /><path
              d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"
            /><line x1="12" y1="17" x2="12.01" y2="17" /></svg
          >
          Clarification Query
        </h3>
        {#if typeof clarificationQuery === "string"}
          <p class="text-sm leading-relaxed" style="color: var(--color-text);">
            {clarificationQuery}
          </p>
        {:else}
          <pre
            class="overflow-x-auto text-xs leading-relaxed"
            style="color: var(--color-text);">{JSON.stringify(
              clarificationQuery,
              null,
              2,
            )}</pre>
        {/if}
      </div>
    {/if}

    {#if !validation && !clarificationQuery}
      <p class="text-sm italic" style="color: var(--color-text-secondary);">
        No additional information available.
      </p>
    {/if}
  </div>
{/snippet}

{#snippet statsTab()}
  <div class="space-y-4">
    {#if usage || costUsd !== null}
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {#if usage?.promptTokens != null}
          <div
            class="rounded-lg border p-3 text-center"
            style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
          >
            <p
              class="text-lg font-bold tabular-nums"
              style="color: var(--color-text);"
            >
              {usage.promptTokens.toLocaleString()}
            </p>
            <p class="text-xs" style="color: var(--color-text-secondary);">
              Prompt Tokens
            </p>
          </div>
        {/if}
        {#if usage?.completionTokens != null}
          <div
            class="rounded-lg border p-3 text-center"
            style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
          >
            <p
              class="text-lg font-bold tabular-nums"
              style="color: var(--color-text);"
            >
              {usage.completionTokens.toLocaleString()}
            </p>
            <p class="text-xs" style="color: var(--color-text-secondary);">
              Completion Tokens
            </p>
          </div>
        {/if}
        {#if usage?.totalTokens != null}
          <div
            class="rounded-lg border p-3 text-center"
            style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
          >
            <p
              class="text-lg font-bold tabular-nums"
              style="color: var(--color-text);"
            >
              {usage.totalTokens.toLocaleString()}
            </p>
            <p class="text-xs" style="color: var(--color-text-secondary);">
              Total Tokens
            </p>
          </div>
        {/if}
        {#if totalCost !== null}
          <div
            class="rounded-lg border p-3 text-center"
            style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
          >
            <p
              class="text-lg font-bold tabular-nums"
              style="color: var(--color-primary);"
            >
              ${totalCost.toFixed(4)}
            </p>
            <p class="text-xs" style="color: var(--color-text-secondary);">
              Cost (USD)
            </p>
          </div>
        {/if}
      </div>
    {/if}

    {#if planningAttempts.length > 0}
      <div>
        <h3
          class="mb-2 text-xs font-semibold uppercase tracking-wide"
          style="color: var(--color-text-secondary);"
        >
          Planning Attempts
        </h3>
        <div
          class="overflow-x-auto rounded-lg border"
          style="border-color: var(--color-border);"
        >
          <table class="w-full text-left text-xs">
            <thead>
              <tr style="background-color: var(--color-bg-secondary);">
                <th
                  class="px-3 py-2 font-medium"
                  style="color: var(--color-text-secondary);">#</th
                >
                <th
                  class="px-3 py-2 font-medium"
                  style="color: var(--color-text-secondary);">Model</th
                >
                <th
                  class="px-3 py-2 font-medium"
                  style="color: var(--color-text-secondary);">Duration</th
                >
                <th
                  class="px-3 py-2 font-medium text-right"
                  style="color: var(--color-text-secondary);">Cost</th
                >
                <th
                  class="px-3 py-2 font-medium text-right"
                  style="color: var(--color-text-secondary);">Tokens</th
                >
              </tr>
            </thead>
            <tbody>
              {#each planningAttempts as stat, i}
                <tr class="border-t" style="border-color: var(--color-border);">
                  <td
                    class="px-3 py-2 font-medium"
                    style="color: var(--color-text);"
                    >{stat.attempt ?? i + 1}</td
                  >

                  <td
                    class="px-3 py-2 font-mono"
                    style="color: var(--color-text);"
                    >{stat.generationStats.model ?? "—"}</td
                  >
                  <td
                    class="px-3 py-2 font-mono"
                    style="color: var(--color-text);"
                    >{stat.generationStats.generation_time != null
                      ? `${(stat.generationStats?.generation_time / 1000).toFixed(2)}s`
                      : "—"}</td
                  >
                  <td
                    class="px-3 py-2 text-right tabular-nums"
                    style="color: var(--color-text);"
                  >
                    {stat.generationStats.generation_time != null
                      ? `$${(stat.generationStats?.total_cost).toFixed(4)}`
                      : "—"}
                  </td>
                  <td
                    class="px-3 py-2 text-right tabular-nums"
                    style="color: var(--color-text);"
                  >
                    {stat.usage?.totalTokens?.toLocaleString() ?? "—"}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    {/if}

    {#if !usage && costUsd === null && planningAttempts.length === 0}
      <p class="text-sm italic" style="color: var(--color-text-secondary);">
        No statistics available.
      </p>
    {/if}
  </div>
{/snippet}

<!-- Admin Execute Modal -->
{#if isAdmin}
  <Modal bind:open={showExecuteModal} size="sm">
    {#snippet header()}
      <h2 class="text-lg font-bold" style="color: var(--color-text);">
        Execute Plan
      </h2>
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
          <label
            for="exec-provider"
            class="mb-1 block text-sm font-medium"
            style="color: var(--color-text);">Provider (optional)</label
          >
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
          <label
            for="exec-model"
            class="mb-1 block text-sm font-medium"
            style="color: var(--color-text);">Model (optional)</label
          >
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
          onclick={() => {
            showExecuteModal = false;
          }}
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
            <svg
              class="mr-1 inline h-4 w-4 animate-spin"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              ><circle
                class="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                stroke-width="4"
              ></circle><path
                class="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
              ></path></svg
            >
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
    <h2 class="text-lg font-bold" style="color: var(--color-text);">
      Delete Plan
    </h2>
  {/snippet}

  <p class="text-sm" style="color: var(--color-text-secondary);">
    Are you sure you want to delete this plan? This action cannot be undone.
  </p>

  {#snippet footer()}
    <div class="flex justify-end gap-2">
      <button
        onclick={() => {
          showDeleteConfirm = false;
        }}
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
            <svg
              class="mr-1 inline h-4 w-4 animate-spin"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              ><circle
                class="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                stroke-width="4"
              ></circle><path
                class="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
              ></path></svg
            >
          {/if}
          Delete
        </button>
      </form>
    </div>
  {/snippet}
</Modal>
