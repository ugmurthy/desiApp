<script lang="ts">
  import { page } from "$app/state";
  import { navigating } from "$app/stores";
  import { enhance } from "$app/forms";
  import { invalidateAll } from "$app/navigation";
  import { tick } from "svelte";
  import { Modal, Skeleton, Tooltip } from "$lib/components";
  import { toastStore } from "$lib/stores/toast";
  import { parseSSEEvents } from "$lib/utils/plan-metadata.svelte";
  import PlanDeleteModal from "./[id]/PlanDeleteModal.svelte";

  interface Plan {
    id: string;
    dagTitle: string;
    dagId?: string;
    dagStatus: string;
    status?: string;
    createdAt: string;
    updatedAt?: string;
  }

  let { data, form } = $props();

  let extraPlans = $state<Plan[]>([]);
  let extraHasMore = $state<boolean | null>(null);
  let currentOffset = $state(0);
  let isLoadingMore = $state(false);

  let query = $derived(data.query);
  let serverPlans = $derived((data.plans ?? []) as Plan[]);
  let allPlans = $derived([...serverPlans, ...extraPlans]);
  let currentHasMore = $derived(extraHasMore ?? (data.hasMore ?? false));

  $effect(() => {
    // Reset accumulated extras when server data changes (filters, navigation)
    void data.plans;
    void data.hasMore;
    extraPlans = [];
    extraHasMore = null;
    currentOffset = (data.query?.offset ?? 0) + (data.plans?.length ?? 0);
  });

  let searchQuery = $state("");
  let committedSearch = $state("");
  let filteredPlans = $derived(
    committedSearch.trim() === ""
      ? allPlans
      : allPlans.filter((p) =>
          (p.dagTitle ?? "")
            .toLowerCase()
            .includes(committedSearch.trim().toLowerCase()),
        ),
  );

  async function loadMore() {
    if (isLoadingMore || !currentHasMore) return;
    isLoadingMore = true;
    try {
      const sp = new URLSearchParams();
      sp.set("offset", String(currentOffset));
      sp.set("limit", String(query.limit));
      if (query.status) sp.set("status", query.status);
      if (query.createdAfter) sp.set("createdAfter", query.createdAfter);
      if (query.createdBefore) sp.set("createdBefore", query.createdBefore);

      const res = await fetch(`/api/v2/plans?${sp.toString()}`);
      if (!res.ok) throw new Error("Failed to load more plans");

      const result = await res.json();
      const newPlans = (result.plans ?? []) as Plan[];
      extraPlans = [...extraPlans, ...newPlans];
      extraHasMore = result.hasMore ?? false;
      currentOffset += newPlans.length;
    } catch (err) {
      toastStore.addToast({ variant: "error", title: "Failed to load more plans" });
    } finally {
      isLoadingMore = false;
    }
  }
  let error = $derived(data.error);
  let isNavigating = $derived(!!$navigating);

  const user = $derived(page.data.user as { role: string } | null);
  const isMember = $derived(user != null && user.role !== "admin");
  const isAdmin = $derived(user != null && user.role === "admin");

  let goalText = $state("");
  let isSubmitting = $state(false);
  let showComposer = $state(false);
  let showDateFilters = $state(false);

  let clarificationDagId = $state<string | null>(null);
  let clarificationQuery = $state<string | null>(null);
  let clarificationGoalText = $state("");
  let clarificationResponse = $state("");
  let isClarifying = $state(false);
  let clarificationForm = $state<HTMLFormElement | null>(null);
  let planLoadForm = $state<HTMLFormElement | null>(null);

  let formAction = $state<"createPlan" | "createExecute">("createExecute");

  let editPlanId = $state<string | null>(null);
  let showEditModal = $state(false);
  let isLoadingPlan = $state(false);
  let isUpdatingPlan = $state(false);
  let updateAction = $state<"save" | "execute">("save");
  let editDagTitle = $state("");
  let editGoalText = $state("");
  let editCronSchedule = $state("");
  let editTimezone = $state("");
  let editProvider = $state("openrouter");
  let editModel = $state("");

  let showDeleteConfirm = $state(false);
  let deletePlanId = $state<string | null>(null);

  let streamExecutionId = $state<string | null>(null);
  let streamStatus = $state<
    "idle" | "connecting" | "open" | "error" | "closed"
  >("idle");
  let streamEvents = $state<
    { id: number; timestamp: string; type: string; data: string }[]
  >([]);
  let streamAbort: AbortController | null = null;
  let showStream = $derived(streamStatus !== "idle" || streamEvents.length > 0);
  let isClarificationMode = $derived(clarificationDagId !== null);

  function dismissStream() {
    if (streamAbort) {
      streamAbort.abort();
      streamAbort = null;
    }
    streamExecutionId = null;
    streamStatus = "idle";
    streamEvents = [];
  }

  $effect(() => {
    if (typeof window === "undefined") return;
    if (!streamExecutionId) return;

    if (streamAbort) {
      streamAbort.abort();
      streamAbort = null;
    }

    const controller = new AbortController();
    streamAbort = controller;
    streamStatus = "connecting";
    streamEvents = [];

    const url = `/api/v2/executions/${streamExecutionId}/events`;

    (async () => {
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok || !res.body) {
          streamStatus = "error";
          return;
        }
        streamStatus = "open";
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let sseBuffer = "";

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
            streamEvents = [
              {
                id: streamEvents.length + 1,
                timestamp: new Date().toLocaleTimeString(),
                type: evt.type,
                data: formatted,
              },
              ...streamEvents,
            ].slice(0, 50);
          }
        }
        streamStatus = "closed";
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          streamStatus = "closed";
        } else {
          streamStatus = "error";
        }
      }
    })();

    return () => {
      controller.abort();
      streamStatus = "closed";
      if (streamAbort === controller) streamAbort = null;
    };
  });

  const streamBadgeColors: Record<
    string,
    { bg: string; text: string; label: string }
  > = {
    idle: { bg: "rgba(148, 163, 184, 0.1)", text: "#64748b", label: "Idle" },
    connecting: {
      bg: "rgba(234, 179, 8, 0.1)",
      text: "#ca8a04",
      label: "Connecting...",
    },
    open: { bg: "rgba(34, 197, 94, 0.1)", text: "#16a34a", label: "Live" },
    error: { bg: "rgba(239, 68, 68, 0.1)", text: "#dc2626", label: "Error" },
    closed: { bg: "rgba(148, 163, 184, 0.1)", text: "#64748b", label: "Done" },
  };
  let streamBadge = $derived(
    streamBadgeColors[streamStatus] ?? streamBadgeColors.idle,
  );

  $effect(() => {
    if (form && (form as { mode?: string }).mode === "loadClarification") {
      clarificationDagId =
        (form as { dagId?: string }).dagId ?? clarificationDagId;
      clarificationQuery =
        (form as { clarificationQuery?: string | null }).clarificationQuery ??
        null;
      clarificationGoalText =
        (form as { goalText?: string | null }).goalText ?? "";
      clarificationResponse = "";
      showComposer = true;
      return;
    }
    if (form && (form as { mode?: string }).mode === "loadPlan") {
      const plan = (form as {
        plan?: {
          id?: string;
          dagTitle?: string;
          goalText?: string;
          cronSchedule?: string;
          timezone?: string;
          scheduleActive?: boolean;
          provider?: string;
          model?: string;
        };
      }).plan;
      editPlanId = plan?.id ?? editPlanId;
      editDagTitle = plan?.dagTitle ?? "";
      editGoalText = plan?.goalText ?? "";
      editCronSchedule = plan?.cronSchedule ?? "";
      editTimezone = plan?.timezone ?? "";
      editProvider = plan?.provider ?? "openrouter";
      editModel = plan?.model ?? "";
      isLoadingPlan = false;
      showEditModal = true;
      return;
    }
    if (form && "status" in form) {
      if (form.status === "success") {
        const wasClarifying = clarificationDagId !== null;
        const execId = (form as { executionId?: string | null }).executionId;
        if (execId) {
          streamExecutionId = execId;
        }
        goalText = "";
        clarificationDagId = null;
        clarificationQuery = null;
        clarificationGoalText = "";
        clarificationResponse = "";
        formAction = "createExecute";
        showComposer = !!execId;
        toastStore.addToast({
          variant: "success",
          title: wasClarifying
            ? "Clarification submitted"
            : "Plan created successfully",
        });
        invalidateAll();
      } else if (form.status === "pending") {
        const pendingForm = form as {
          dagId?: string;
          clarificationQuery?: string | null;
          executionId?: string | null;
        };
        const execId = pendingForm.executionId ?? null;
        if (execId) {
          streamExecutionId = execId;
        }
        if (pendingForm.clarificationQuery) {
          clarificationDagId = pendingForm.dagId ?? null;
          clarificationQuery = pendingForm.clarificationQuery;
          clarificationGoalText = "";
          clarificationResponse = "";
          showComposer = true;
        } else {
          showComposer = !!execId;
        }
      }
    }
    if (form && (form as { action?: string }).action === "updatePlan") {
      const status = (form as { status?: string }).status;
      const wasExecuted = status === "executed";
      const executionId = (form as { executionId?: string | null }).executionId;
      toastStore.addToast({
        variant: "success",
        title: wasExecuted
          ? `Plan saved and executed${executionId ? ` (ID: ${executionId})` : ""}`
          : "Plan saved successfully",
      });
      showEditModal = false;
      isUpdatingPlan = false;
      updateAction = "save";
      invalidateAll();
    }
    if (form && (form as { action?: string }).action === "execute") {
      const executionId = (form as { executionId?: string | null }).executionId;
      if (executionId) {
        streamExecutionId = executionId;
        showComposer = true;
      }
      toastStore.addToast({
        variant: "success",
        title: `Plan executed${executionId ? ` (ID: ${executionId})` : ""}`,
      });
      invalidateAll();
    }
    if (form && (form as { action?: string }).action === "deletePlan") {
      if ((form as { status?: string }).status === "deleted") {
        toastStore.addToast({
          variant: "success",
          title: "Plan deleted successfully",
        });
        showDeleteConfirm = false;
        deletePlanId = null;
        invalidateAll();
      }
    }
    if (form && "error" in form) {
      toastStore.addToast({
        variant: "error",
        title: (form as { error?: string }).error ?? "An error occurred",
      });
      isLoadingPlan = false;
      isUpdatingPlan = false;
    }
  });

  function handleKeydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      const form = (e.target as HTMLElement)?.closest("form");
      if (form) form.requestSubmit();
    }
  }

  function handleEditKeydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      const form = (e.target as HTMLElement)?.closest("form");
      if (form) form.requestSubmit();
    }
  }

  const statusColors: Record<string, { bg: string; text: string }> = {
    active: { bg: "rgba(34, 197, 94, 0.1)", text: "#16a34a" },
    success: { bg: "rgba(34, 197, 94, 0.1)", text: "#16a34a" },
    pending: { bg: "rgba(234, 179, 8, 0.1)", text: "#ca8a04" },
    paused: { bg: "rgba(234, 179, 8, 0.1)", text: "#ca8a04" },
    failed: { bg: "rgba(239, 68, 68, 0.1)", text: "#dc2626" },
    validation_error: { bg: "rgba(239, 68, 68, 0.1)", text: "#dc2626" },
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

  function formatDate(dateStr: string): string {
    try {
      return new Date(dateStr).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  }

  function buildUrl(
    params: Record<string, string | number | undefined>,
  ): string {
    const sp = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "" && value !== "all") {
        sp.set(key, String(value));
      }
    }
    const qs = sp.toString();
    return qs ? `/plans?${qs}` : "/plans";
  }

  const STATUSES = ["all", "success", "pending", "failed"] as const;

  let activeStatus = $derived(query.status ?? "all");

  function statusFilterUrl(status: string): string {
    return buildUrl({
      status: status === "all" ? undefined : status,
      createdAfter: query.createdAfter,
      createdBefore: query.createdBefore,
      limit: query.limit !== 20 ? query.limit : undefined,
      offset: undefined,
    });
  }

  let dateFrom = $state("");
  let dateTo = $state("");

  $effect(() => {
    dateFrom = query.createdAfter ?? "";
    dateTo = query.createdBefore ?? "";
    showDateFilters = !!(query.createdAfter || query.createdBefore);
  });

  function applyDateFilter() {
    const url = buildUrl({
      status: query.status,
      createdAfter: dateFrom || undefined,
      createdBefore: dateTo || undefined,
      limit: query.limit !== 20 ? query.limit : undefined,
      offset: undefined,
    });
    window.location.href = url;
  }

  function clearDateFilter() {
    dateFrom = "";
    dateTo = "";
    const url = buildUrl({
      status: query.status,
      limit: query.limit !== 20 ? query.limit : undefined,
      offset: undefined,
    });
    window.location.href = url;
  }

  function clearSearch() {
    searchQuery = "";
    committedSearch = "";
  }

  function handleSearchKeydown(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      committedSearch = searchQuery.trim();
    }
  }

  function isPendingStatus(status?: string) {
    const normalized = status?.toLowerCase();
    return normalized === "pending" || normalized === "clarification_needed";
  }

  function openClarification(planId: string) {
    clarificationDagId = planId;
    clarificationQuery = null;
    clarificationGoalText = "";
    clarificationResponse = "";
    showComposer = true;
    if (clarificationForm) {
      clarificationForm.requestSubmit();
    }
  }

  async function openEditPlan(planId: string) {
    editPlanId = planId;
    editDagTitle = "";
    editGoalText = "";
    editCronSchedule = "";
    editTimezone = "";
    editProvider = "openrouter";
    editModel = "";
    isLoadingPlan = true;
    showEditModal = true;
    await tick();
    if (planLoadForm) {
      planLoadForm.requestSubmit();
    }
  }

  function openDeletePlan(planId: string) {
    deletePlanId = planId;
    showDeleteConfirm = true;
  }
</script>

<section
  class="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8"
  class:pb-24={isMember || isAdmin}
>
  <div class="mb-4 flex items-center justify-between sm:mb-6">
    <h1 class="text-xl font-bold sm:text-2xl" style="color: var(--color-text);">
      My Plans
    </h1>
  </div>

  {#if error}
    <div
      class="mb-4 rounded-lg p-4"
      style="background-color: rgba(239, 68, 68, 0.1); color: #dc2626;"
    >
      {error}
    </div>
  {/if}

  <!-- Status Filter Tabs -->
  <div
    class="no-scrollbar mb-4 flex gap-1 overflow-x-auto rounded-lg p-1"
    style="background-color: var(--color-bg-secondary);"
  >
    {#each STATUSES as status}
      <a
        href={statusFilterUrl(status)}
        class="shrink-0 rounded-md px-3 py-2 text-sm font-medium capitalize transition-colors"
        style="
                                        background-color: {activeStatus ===
        status
          ? 'var(--color-primary)'
          : 'transparent'};
                                        color: {activeStatus === status
          ? '#ffffff'
          : 'var(--color-text-secondary)'};
                                "
      >
        {status}
      </a>
    {/each}
  </div>

  <div class="mb-4 flex items-center justify-between">
    <p class="text-sm font-medium" style="color: var(--color-text-secondary);">
      Filter by date
    </p>
    <button
      type="button"
      onclick={() => {
        showDateFilters = !showDateFilters;
      }}
      class="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border"
      style="border-color: var(--color-border); color: var(--color-text-secondary);"
      aria-label="Toggle date filters"
    >
      {#if query.createdAfter || query.createdBefore}
        <span
          class="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full"
          style="background-color: var(--color-primary);"
        ></span>
      {/if}
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M10 4h4" />
        <path d="M11 4v6" />
        <path d="M13 4v6" />
        <path d="M5 10h14" />
        <path d="M6 20h12" />
        <path d="M8 14h8" />
      </svg>
    </button>
  </div>

  {#if showDateFilters}
    <div
      class="mb-6 grid gap-3 sm:grid-cols-[repeat(2,minmax(0,1fr))_auto_auto] sm:items-end"
    >
      <div class="flex flex-col gap-1">
        <label
          for="date-from"
          class="text-xs font-medium"
          style="color: var(--color-text-secondary);">From</label
        >
        <input
          id="date-from"
          type="date"
          bind:value={dateFrom}
          class="h-11 rounded-lg border px-3 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        />
      </div>
      <div class="flex flex-col gap-1">
        <label
          for="date-to"
          class="text-xs font-medium"
          style="color: var(--color-text-secondary);">To</label
        >
        <input
          id="date-to"
          type="date"
          bind:value={dateTo}
          class="h-11 rounded-lg border px-3 text-sm"
          style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
        />
      </div>
      <button
        onclick={applyDateFilter}
        class="h-11 rounded-lg px-4 text-sm font-medium"
        style="background-color: var(--color-primary); color: #ffffff;"
      >
        Apply
      </button>
      {#if query.createdAfter || query.createdBefore}
        <button
          onclick={clearDateFilter}
          class="h-11 rounded-lg border px-4 text-sm font-medium"
          style="border-color: var(--color-border); color: var(--color-text-secondary);"
        >
          Clear
        </button>
      {/if}
    </div>
  {/if}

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
      onkeydown={handleSearchKeydown}
      class="h-11 w-full rounded-lg border py-2 pl-9 pr-10 text-sm"
      style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
    />
    {#if searchQuery.trim()}
      <button
        type="button"
        onclick={clearSearch}
        class="absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full"
        style="color: var(--color-text-secondary);"
        aria-label="Clear search"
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
        >
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      </button>
    {/if}
  </div>

  <!-- Plans List -->
  {#if isNavigating}
    <div class="space-y-3">
      {#each Array(5) as _}
        <Skeleton variant="card" height="4.5rem" />
      {/each}
    </div>
  {:else if filteredPlans.length === 0 && !error}
    <div
      class="flex flex-col items-center justify-center rounded-lg border py-16"
      style="border-color: var(--color-border);"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="48"
        height="48"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        style="color: var(--color-text-secondary); opacity: 0.5;"
      >
        <path
          d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
        /><polyline points="14 2 14 8 20 8" /><line
          x1="16"
          y1="13"
          x2="8"
          y2="13"
        /><line x1="16" y1="17" x2="8" y2="17" />
      </svg>
      {#if searchQuery.trim() && allPlans.length > 0}
        <p
          class="mt-4 text-lg font-medium"
          style="color: var(--color-text-secondary);"
        >
          No matching plans
        </p>
        <p
          class="mt-1 text-sm"
          style="color: var(--color-text-secondary); opacity: 0.7;"
        >
          Try a different search term.
        </p>
      {:else}
        <p
          class="mt-4 text-lg font-medium"
          style="color: var(--color-text-secondary);"
        >
          No plans found
        </p>
        <p
          class="mt-1 text-sm"
          style="color: var(--color-text-secondary); opacity: 0.7;"
        >
          Create a plan to get started.
        </p>
      {/if}
    </div>
  {:else}
    <div class="space-y-2">
      {#each filteredPlans as plan}
        {@const statusLabel = plan.status ?? plan.dagStatus ?? "unknown"}
        <div
          class="flex items-center gap-3 rounded-lg border p-4 transition-colors hover:shadow-sm"
          style="border-color: var(--color-border); background-color: var(--color-bg);"
        >
          <span
            class="inline-block shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
            style="
              background-color: {getStatusColor(statusLabel).bg};
              color: {getStatusColor(statusLabel).text};
            "
          >
            {statusLabel}
          </span>
          <div class="min-w-0 flex-1">
            {#if isPendingStatus(statusLabel)}
              <button
                type="button"
                onclick={() => {
                  openClarification(plan.id);
                }}
                class="text-left"
                aria-label="Provide clarification"
              >
                <span
                  class="truncate text-sm font-medium"
                  style="color: var(--color-text);"
                >
                  {plan.dagTitle || "Untitled Plan"}
                </span>
              </button>
            {:else}
              <a
                href="/plans/{plan.id}"
                class="block truncate text-sm font-medium"
                style="color: var(--color-text);"
              >
                {plan.dagTitle || "Untitled Plan"}
              </a>
            {/if}
            <span class="text-xs" style="color: var(--color-text-secondary);">
              Created {formatDate(plan.createdAt)}
            </span>
          </div>
          <div class="flex shrink-0 items-center gap-1">
            <Tooltip text="View Executions" position="top">
              <a
                href="/runs/{plan.id}"
                class="inline-flex items-center justify-center rounded border p-1.5 transition-colors"
                style="border-color: var(--color-border); color: var(--color-text-secondary);"
                aria-label="View Executions"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <line x1="9" y1="6" x2="20" y2="6" /><line x1="9" y1="12" x2="20" y2="12" /><line x1="9" y1="18" x2="20" y2="18" />
                  <circle cx="5" cy="6" r="1" fill="currentColor" /><circle cx="5" cy="12" r="1" fill="currentColor" /><circle cx="5" cy="18" r="1" fill="currentColor" />
                </svg>
              </a>
            </Tooltip>
            <Tooltip text="View plan" position="top">
              <a
                href="/plans/{plan.id}"
                class="inline-flex items-center justify-center rounded border p-1.5 transition-colors"
                style="border-color: var(--color-border); color: var(--color-text-secondary);"
                aria-label="View plan"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </a>
            </Tooltip>
            <Tooltip text="Edit plan" position="top">
              <button
                type="button"
                onclick={() => openEditPlan(plan.id)}
                class="rounded border p-1.5 transition-colors"
                style="border-color: var(--color-border); color: var(--color-text-secondary);"
                aria-label="Edit plan"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                  <path d="m15 5 4 4" />
                </svg>
              </button>
            </Tooltip>
            <Tooltip text="Execute Plan" position="top">
              <form method="POST" action="?/execute" use:enhance={() => {
                return async ({ update }) => {
                  await update();
                };
              }}>
                <input type="hidden" name="planId" value={plan.id} />
                <button
                  type="submit"
                  class="inline-flex items-center justify-center rounded border p-1.5 transition-colors"
                  style="border-color: var(--color-border); color: var(--color-text-secondary);"
                  aria-label="Execute Plan"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polygon points="5 3 19 12 5 21 5 3" />
                  </svg>
                </button>
              </form>
            </Tooltip>
            <Tooltip text="Delete plan" position="top">
              <button
                type="button"
                onclick={() => openDeletePlan(plan.id)}
                class="rounded border p-1.5 transition-colors"
                style="border-color: var(--color-border); color: #dc2626;"
                aria-label="Delete plan"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
                </svg>
              </button>
            </Tooltip>
          </div>
        </div>
      {/each}
    </div>

    <!-- Load More -->
    {#if currentHasMore}
      <div class="mt-6 flex justify-center">
        <button
          type="button"
          onclick={loadMore}
          disabled={isLoadingMore}
          class="rounded-lg border px-6 py-2 text-sm font-medium transition-colors disabled:opacity-50"
          style="border-color: var(--color-border); color: var(--color-text);"
        >
          {#if isLoadingMore}
            <svg
              class="mr-2 inline h-4 w-4 animate-spin"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"></path>
            </svg>
            Loading…
          {:else}
            Load more
          {/if}
        </button>
      </div>
    {/if}
  {/if}
</section>

<!-- Chat-like Input (sticky bottom) -->
{#if isMember || isAdmin}
  <form
    method="POST"
    action="?/loadPlan"
    bind:this={planLoadForm}
    use:enhance={() => {
      isLoadingPlan = true;
      return async ({ update }) => {
        await update({ reset: false });
      };
    }}
    class="hidden"
  >
    <input type="hidden" name="planId" value={editPlanId ?? ""} />
  </form>
  <form
    method="POST"
    action="?/loadClarification"
    bind:this={clarificationForm}
    use:enhance={() => {
      isClarifying = true;
      return async ({ update }) => {
        isClarifying = false;
        await update({ reset: false });
      };
    }}
    class="hidden"
  >
    <input type="hidden" name="dagId" value={clarificationDagId ?? ""} />
  </form>
  <Modal bind:open={showComposer} size="lg">
    {#snippet header()}
      <div class="flex items-center justify-between">
        <div>
          {#if isClarificationMode}
            <p
              class="text-xs font-semibold uppercase tracking-wide"
              style="color: var(--color-text-secondary);"
            >
              Clarification Required
            </p>
            <p
              class="mt-1 text-lg font-semibold"
              style="color: var(--color-text);"
            >
              Provide a response to continue
            </p>
          {:else}
            <p
              class="text-xs font-semibold uppercase tracking-wide"
              style="color: var(--color-text-secondary);"
            >
              Create Plan
            </p>
            <p
              class="mt-1 text-lg font-semibold"
              style="color: var(--color-text);"
            >
              Describe the goal for this plan
            </p>
          {/if}
        </div>
      </div>
    {/snippet}
    <div class="space-y-4">
      {#if showStream}
        <div
          class="rounded-lg border"
          style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
        >
          <div class="flex items-center justify-between px-3 py-2">
            <div class="flex items-center gap-2">
              <span
                class="text-xs font-semibold uppercase tracking-wide"
                style="color: var(--color-text-secondary);"
              >
                Execution Events
              </span>
              <span
                class="rounded-full px-2 py-0.5 text-[10px] font-medium"
                style="background-color: {streamBadge.bg}; color: {streamBadge.text};"
              >
                {streamBadge.label}
              </span>
            </div>
            <button
              type="button"
              onclick={dismissStream}
              class="rounded p-0.5 transition-colors hover:opacity-70"
              style="color: var(--color-text-secondary);"
              aria-label="Dismiss execution events"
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
                ><line x1="18" y1="6" x2="6" y2="18"></line><line
                  x1="6"
                  y1="6"
                  x2="18"
                  y2="18"
                ></line></svg
              >
            </button>
          </div>
          <div class="max-h-40 overflow-y-auto px-3 pb-2">
            {#if streamEvents.length === 0}
              <p
                class="py-2 text-xs italic"
                style="color: var(--color-text-secondary);"
              >
                Waiting for events...
              </p>
            {:else}
              <div class="space-y-1">
                {#each streamEvents as event}
                  <div
                    class="flex items-start gap-2 rounded px-2 py-1 text-xs"
                    style="background-color: var(--color-bg);"
                  >
                    <span
                      class="shrink-0 font-mono"
                      style="color: var(--color-text-secondary);"
                      >{event.timestamp}</span
                    >
                    <span
                      class="shrink-0 rounded px-1 py-0.5 font-mono uppercase"
                      style="background-color: rgba(99, 102, 241, 0.1); color: var(--color-primary);"
                      >{event.type}</span
                    >
                    <pre
                      class="min-w-0 flex-1 overflow-x-auto whitespace-pre-wrap break-all"
                      style="color: var(--color-text);">{event.data}</pre>
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        </div>
      {/if}
      {#if clarificationQuery}
        <div
          class="rounded-lg border p-3"
          style="border-color: var(--color-primary); background-color: rgba(99, 102, 241, 0.05);"
        >
          <p
            class="mb-1 text-xs font-semibold uppercase tracking-wide"
            style="color: var(--color-primary);"
          >
            Clarification Needed
          </p>
          <p class="text-sm" style="color: var(--color-text);">
            {clarificationQuery}
          </p>
        </div>
      {:else if isClarifying}
        <p class="text-sm italic" style="color: var(--color-text-secondary);">
          Loading clarification...
        </p>
      {:else if isClarificationMode}
        <p class="text-sm italic" style="color: var(--color-text-secondary);">
          Clarification details are unavailable.
        </p>
      {/if}
      <form
        method="POST"
        action="?/{isClarificationMode ? 'resumeClarification' : formAction}"
        use:enhance={() => {
          isSubmitting = true;
          return async ({ update }) => {
            isSubmitting = false;
            await update({ reset: false });
          };
        }}
        class="space-y-3"
      >
        {#if isClarificationMode}
          <input type="hidden" name="dagId" value={clarificationDagId ?? ""} />
          <textarea
            id="clarification-goal"
            value={clarificationGoalText + "\n" + clarificationResponse}
            rows="4"
            readonly
            class="w-full resize-none rounded-lg border px-3 py-2 text-sm"
            style="background-color: var(--color-bg-secondary); border-color: var(--color-border); color: var(--color-text);"
          ></textarea>
          <textarea
            id="clarification-response"
            name="userResponse"
            bind:value={clarificationResponse}
            placeholder="Provide the clarification response..."
            rows="4"
            onkeydown={handleKeydown}
            disabled={isSubmitting}
            class="w-full resize-none rounded-lg border px-3 py-2 text-sm"
            style="background-color: var(--color-bg); border-color: var(--color-primary); color: var(--color-text);"
          ></textarea>
          <button
            type="submit"
            disabled={isSubmitting ||
              !clarificationResponse.trim() ||
              isClarifying}
            class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
            style="background-color: var(--color-primary); color: #ffffff;"
          >
            {#if isSubmitting}
              <svg
                class="inline h-4 w-4 animate-spin"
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
            {:else}
              Submit Clarification
            {/if}
          </button>
        {:else}
          <input type="hidden" name="agentName" value="DecomposerV8" />
          <textarea
            id="plan-fab"
            name="goalText"
            bind:value={goalText}
            placeholder="Describe your plan goal..."
            rows="6"
            onkeydown={handleKeydown}
            disabled={isSubmitting}
            class="w-full resize-none rounded-lg border px-3 py-2 text-sm"
            style="background-color: var(--color-bg); border-color: var(--color-primary); color: var(--color-text);"
          ></textarea>
          <div class="flex flex-wrap gap-2">
            <Tooltip text="Create Plan" position="top">
              <button
                type="submit"
                disabled={isSubmitting || !goalText.trim()}
                onclick={() => {
                  formAction = "createPlan";
                }}
                class="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
                style="border-color: var(--color-border); color: var(--color-text);"
              >
                {#if isSubmitting && formAction === "createPlan"}
                  <svg
                    class="inline h-4 w-4 animate-spin"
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
                {:else}
                  Create Plan
                {/if}
              </button>
            </Tooltip>
            <Tooltip text="Create & Execute" position="top">
              <button
                type="submit"
                disabled={isSubmitting || !goalText.trim()}
                onclick={() => {
                  formAction = "createExecute";
                }}
                class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
                style="background-color: var(--color-primary); color: #ffffff;"
              >
                {#if isSubmitting && formAction === "createExecute"}
                  <svg
                    class="inline h-4 w-4 animate-spin"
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
                {:else}
                  Create & Execute
                {/if}
              </button>
            </Tooltip>
          </div>
        {/if}
      </form>
    </div>
  </Modal>
  <Modal bind:open={showEditModal} size="lg">
    {#snippet header()}
      <div>
        <p
          class="text-xs font-semibold uppercase tracking-wide"
          style="color: var(--color-text-secondary);"
        >
          Edit Plan
        </p>
        <p class="mt-1 text-lg font-semibold" style="color: var(--color-text);">
          Update plan details
        </p>
      </div>
    {/snippet}
    {#if isLoadingPlan}
      <div class="space-y-3">
        <Skeleton variant="text" width="40%" height="1.5rem" />
        <Skeleton variant="card" height="8rem" />
        <Skeleton variant="card" height="3rem" />
      </div>
    {:else}
      <form
        method="POST"
        action="?/updatePlan"
        use:enhance={() => {
          isUpdatingPlan = true;
          return async ({ update }) => {
            isUpdatingPlan = false;
            await update({ reset: false });
          };
        }}
        class="space-y-4"
      >
        <input type="hidden" name="updateMode" value={updateAction} />
        <input type="hidden" name="provider" value={editProvider} />
        <input type="hidden" name="model" value={editModel} />
        <input type="hidden" name="agentName" value="DecomposerV8" />
        <div class="space-y-2">
          <label
            for="edit-dag-title"
            class="text-sm font-medium"
            style="color: var(--color-text);"
          >
            Plan title
          </label>
          <input
            id="edit-dag-title"
            name="dagTitle"
            type="text"
            bind:value={editDagTitle}
            class="w-full rounded-lg border px-3 py-2 text-sm"
            style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
          />
        </div>
        <div class="space-y-2">
          <label
            for="edit-goal-text"
            class="text-sm font-medium"
            style="color: var(--color-text);"
          >
            Goal text
          </label>
          <textarea
            id="edit-goal-text"
            name="goalText"
            rows="5"
            bind:value={editGoalText}
            onkeydown={handleEditKeydown}
            class="w-full resize-none rounded-lg border px-3 py-2 text-sm"
            style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
          ></textarea>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="space-y-2">
            <label
              for="edit-cron"
              class="text-sm font-medium"
              style="color: var(--color-text);"
            >
              Cron schedule
            </label>
            <input
              id="edit-cron"
              name="cronSchedule"
              type="text"
              bind:value={editCronSchedule}
              placeholder="0 9 * * 1-5"
              class="w-full rounded-lg border px-3 py-2 text-sm"
              style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
            />
          </div>
          <div class="space-y-2">
            <label
              for="edit-timezone"
              class="text-sm font-medium"
              style="color: var(--color-text);"
            >
              Timezone
            </label>
            <input
              id="edit-timezone"
              name="timezone"
              type="text"
              bind:value={editTimezone}
              placeholder="UTC"
              class="w-full rounded-lg border px-3 py-2 text-sm"
              style="background-color: var(--color-bg); border-color: var(--color-border); color: var(--color-text);"
            />
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={isUpdatingPlan || !editDagTitle.trim() || !editGoalText.trim()}
            onclick={() => {
              updateAction = "save";
            }}
            class="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-50"
            style="border-color: var(--color-border); color: var(--color-text);"
          >
            {#if isUpdatingPlan && updateAction === "save"}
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
            Save plan
          </button>
          <button
            type="submit"
            disabled={isUpdatingPlan || !editDagTitle.trim() || !editGoalText.trim()}
            onclick={() => {
              updateAction = "execute";
            }}
            class="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
            style="background-color: var(--color-primary); color: #ffffff;"
          >
            {#if isUpdatingPlan && updateAction === "execute"}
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
            Save & Execute
          </button>
        </div>
      </form>
    {/if}
  </Modal>
  <PlanDeleteModal
    bind:open={showDeleteConfirm}
    planId={deletePlanId}
    action="?/deletePlan"
  />
  <div class="fixed bottom-6 right-6 z-[60] sm:right-8 sm:bottom-8">
    <button
      type="button"
      onclick={() => {
        showComposer = true;
      }}
      class="inline-flex h-14 w-14 items-center justify-center rounded-full shadow-lg"
      style="background-color: var(--color-primary); color: #ffffff;"
      aria-label="Create a new plan"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M12 5v14" />
        <path d="M5 12h14" />
      </svg>
    </button>
  </div>
{/if}
