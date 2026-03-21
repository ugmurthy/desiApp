<script lang="ts">
  import { enhance } from "$app/forms";
  import { invalidateAll } from "$app/navigation";
  import {
    getStatusColor,
    renderMarkdown,
  } from "$lib/utils/plan-metadata.svelte";
  import { toastStore } from "$lib/stores/toast";
  import { CopyDownloadActions } from "$lib/components";

  let { data, form } = $props();

  interface EnrichedExecution {
    id: string;
    status?: string;
    primaryIntent?: string;
    totalTasks?: number;
    completedTasks?: number;
    failedTasks?: number;
    waitingTasks?: number;
    durationMs?: number;
    totalCostUsd?: number;
    totalUsage?: { totalTokens?: number; promptTokens?: number; completionTokens?: number };
    startedAt?: string;
    retryCount?: number;
    synthesisResult?: string;
    finalResult?: unknown;
    suspendedReason?: string;
  }

  interface ExecutionStepView {
    title: string;
    status: string | null;
    result: string | null;
    details: Record<string, unknown> | null;
    raw: string | null;
    isRaw: boolean;
  }

  const runId = $derived((data as { runId: string }).runId);
  const dagTitle = $derived((data as { dagTitle: string }).dagTitle);
  const executions = $derived(
    ((data as { executions: unknown }).executions ?? []) as EnrichedExecution[],
  );
  const pageError = $derived((data as { error: string | null }).error);

  interface ArtifactView {
    path: string;
    content: string | null;
  }

  let activePanel = $state<{
    id: string;
    mode: "result" | "subSteps" | "files";
  } | null>(null);
  let panelHtml = $state<string | null>(null);
  let panelText = $state<string | null>(null);
  let subSteps = $state<ExecutionStepView[]>([]);
  let subStepsRawPayload = $state<Record<string, unknown> | null>(null);
  let openStepIndex = $state<number | null>(null);
  let artifacts = $state<ArtifactView[]>([]);
  let openArtifactIndex = $state<number | null>(null);
  let actionLoading = $state<{
    id: string;
    mode: "result" | "subSteps" | "files" | "delete";
  } | null>(null);
  let lastHandledActionKey = $state<string | null>(null);

  const safeJsonStringify = (value: unknown) => {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return '"[unserializable value]"';
    }
  };

  const formatDuration = (ms: number | undefined) => {
    if (ms == null) return "—";
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const mins = Math.floor(ms / 60000);
    const secs = ((ms % 60000) / 1000).toFixed(0);
    return `${mins}m ${secs}s`;
  };

  const formatCost = (cost: number | undefined) => {
    if (cost == null) return "—";
    return `$${cost.toFixed(4)}`;
  };

  const normalizeUsage = (usage: unknown): EnrichedExecution['totalUsage'] => {
    if (!usage || typeof usage !== 'object') return undefined;
    const u = usage as Record<string, unknown>;
    return {
      totalTokens: (u.totalTokens ?? u.total_tokens) as number | undefined,
      promptTokens: (u.promptTokens ?? u.prompt_tokens) as number | undefined,
      completionTokens: (u.completionTokens ?? u.completion_tokens) as number | undefined,
    };
  };

  const formatTokens = (rawUsage: unknown) => {
    const usage = normalizeUsage(rawUsage);
    if (!usage?.totalTokens) return '—';
    return usage.totalTokens.toLocaleString();
  };

  const formatTokensTooltip = (rawUsage: unknown) => {
    const usage = normalizeUsage(rawUsage);
    if (!usage) return '';
    const prompt = usage.promptTokens?.toLocaleString() ?? '—';
    const completion = usage.completionTokens?.toLocaleString() ?? '—';
    return `Prompt: ${prompt} | Completion: ${completion}`;
  };

  const formatDate = (dateStr: string | undefined) => {
    if (!dateStr) return "—";
    try {
      return new Date(dateStr).toLocaleString();
    } catch {
      return dateStr;
    }
  };

  const formatExecutionStepDetails = (details: Record<string, unknown>) => {
    return Object.entries(details).map(([key, value]) => {
      if (value == null) return { key, value: null, isJson: false };
      if (typeof value === "string") return { key, value, isJson: false };
      return { key, value: safeJsonStringify(value), isJson: true };
    });
  };

  const parseSubSteps = (
    payload: Record<string, unknown>,
  ): ExecutionStepView[] => {
    const rawSteps =
      (payload.sub_steps as unknown[]) ??
      (payload.subSteps as unknown[]) ??
      (payload.steps as unknown[]);
    if (!Array.isArray(rawSteps) || rawSteps.length === 0) return [];

    return rawSteps.map((step, index) => {
      if (!step || typeof step !== "object") {
        return {
          title: `Step ${index + 1}`,
          status: null,
          result: null,
          details: null,
          raw: typeof step === "string" ? step : safeJsonStringify(step),
          isRaw: true,
        };
      }
      const record = step as Record<string, unknown>;
      const title =
        (record.description as string) ??
        (record.stepDescription as string) ??
        (record.summary as string) ??
        (record.title as string) ??
        (record.name as string) ??
        (record.id as string) ??
        `Step ${index + 1}`;
      const status = (record.status as string) ?? null;
      const result =
        record.result ??
        record.finalResult ??
        record.final_result ??
        record.output ??
        record.response;
      const details = { ...record } as Record<string, unknown>;
      delete details.result;
      delete details.finalResult;
      delete details.final_result;
      delete details.output;
      delete details.response;
      const resultValue =
        result != null
          ? typeof result === "string"
            ? result
            : safeJsonStringify(result)
          : null;
      return {
        title,
        status,
        result: resultValue,
        details: Object.keys(details).length > 0 ? details : null,
        raw: null,
        isRaw: false,
      };
    });
  };

  const buildResult = (payload: Record<string, unknown>): { html: string; text: string } => {
    const synthesis =
      payload.synthesisResult ?? payload.synthesis_result ?? payload.synthesis;
    const result =
      payload.result ??
      payload.finalResult ??
      payload.final_result ??
      payload.output ??
      payload.response;

    const sections: string[] = [];

    if (synthesis != null) {
      const content =
        typeof synthesis === "string"
          ? synthesis
          : safeJsonStringify(synthesis);
      sections.push(`## Synthesis Result\n\n${content}`);
    }

    if (result != null) {
      const content =
        typeof result === "string"
          ? result
          : `\n\`\`\`json\n${safeJsonStringify(result)}\n\`\`\`\n`;
      sections.push(`## Final Result\n\n${content}`);
    }

    if (sections.length === 0) {
      sections.push("*No result available for this execution.*");
    }

    const markdown = sections.join("\n\n");
    return { html: renderMarkdown(markdown), text: markdown };
  };

  const enhanceAction = (
    id: string,
    mode: "result" | "subSteps" | "files" | "delete",
  ) => {
    return () => {
      lastHandledActionKey = null;
      actionLoading = { id, mode };
      return async ({ update }: { update: () => Promise<void> }) => {
        await update();
      };
    };
  };

  $effect(() => {
    if (!form) return;
    const actionForm = form as {
      executionAction?: string;
      executionId?: string;
      payload?: Record<string, unknown>;
      artifacts?: ArtifactView[];
      error?: string;
    };
    if (!actionForm.executionAction) return;

    const actionKey = `${actionForm.executionAction}:${actionForm.executionId ?? ""}`;
    if (actionKey === lastHandledActionKey) return;
    lastHandledActionKey = actionKey;

    actionLoading = null;

    if (actionForm.error) {
      toastStore.addToast({ variant: "error", title: actionForm.error });
      return;
    }

    if (actionForm.executionAction === "viewResult" && actionForm.executionId) {
      const payload = actionForm.payload;
      if (payload) {
        const { html, text } = buildResult(payload);
        panelHtml = html;
        panelText = text;
        subSteps = [];
        subStepsRawPayload = null;
        openStepIndex = null;
        artifacts = [];
        openArtifactIndex = null;
        activePanel = { id: actionForm.executionId, mode: "result" };
      }
    } else if (
      actionForm.executionAction === "viewSubSteps" &&
      actionForm.executionId
    ) {
      const payload = actionForm.payload;
      if (payload) {
        subSteps = parseSubSteps(payload);
        subStepsRawPayload = payload;
        panelHtml = null;
        openStepIndex = null;
        artifacts = [];
        openArtifactIndex = null;
        activePanel = { id: actionForm.executionId, mode: "subSteps" };
      }
    } else if (
      actionForm.executionAction === "viewFiles" &&
      actionForm.executionId
    ) {
      artifacts = actionForm.artifacts ?? [];
      openArtifactIndex = null;
      panelHtml = null;
      subSteps = [];
      subStepsRawPayload = null;
      openStepIndex = null;
      activePanel = { id: actionForm.executionId, mode: "files" };
    } else if (
      actionForm.executionAction === "delete" &&
      actionForm.executionId
    ) {
      toastStore.addToast({ variant: "success", title: "Execution deleted" });
      if (activePanel?.id === actionForm.executionId) {
        activePanel = null;
        panelHtml = null;
        panelText = null;
        subSteps = [];
        subStepsRawPayload = null;
        artifacts = [];
        openArtifactIndex = null;
      }
      invalidateAll();
    }
  });

  const closePanel = () => {
    activePanel = null;
    panelHtml = null;
    panelText = null;
    subSteps = [];
    subStepsRawPayload = null;
    openStepIndex = null;
    artifacts = [];
    openArtifactIndex = null;
  };

</script>

<section class="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
  <a
    href="/plans"
    class="mb-5 inline-flex items-center gap-2 text-sm font-medium transition-colors"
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

  <div
    class="rounded-lg border p-5"
    style="border-color: var(--color-border); background-color: var(--color-bg);"
  >
    <h1
      class="mb-2 text-xl font-bold sm:text-2xl"
      style="color: var(--color-text);"
    >
      {dagTitle}
    </h1>
    <p class="text-sm" style="color: var(--color-text-secondary);">
      Executions details for: <span class="font-mono">{runId}</span>
    </p>

    {#if pageError}
      <p class="mt-3 text-sm text-red-600">{pageError}</p>
    {:else if executions.length === 0}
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
      <!-- Desktop table -->
      <div class="mt-4 hidden overflow-x-auto sm:block">
        <table class="w-full text-left text-sm">
          <thead>
            <tr
              class="border-b text-xs font-semibold uppercase tracking-wide"
              style="border-color: var(--color-border); color: var(--color-text-secondary);"
            >
              <th class="py-2 pr-3">Status</th>
              <th class="py-2 pr-3">Intent</th>
              <th class="py-2 pr-3">Tasks</th>
              <th class="py-2 pr-3">Duration</th>
              <th class="py-2 pr-3">Cost</th>
              <th class="py-2 pr-3">Tokens</th>
              <th class="py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {#each executions as exec, i (exec.id ?? i)}
              <tr class="border-b" style="border-color: var(--color-border);">
                <td class="py-3 pr-3">
                  <span
                    class="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                    style="
                      background-color: {getStatusColor(exec.status ?? '').bg};
                      color: {getStatusColor(exec.status ?? '').text};
                    "
                    title="Started: {formatDate(exec.startedAt)}"
                  >
                    {exec.status ?? "unknown"}
                  </span>
                </td>
                <td
                  class="max-w-[200px] truncate py-3 pr-3 text-xs"
                  style="color: var(--color-text);"
                  title={exec.primaryIntent ?? ""}
                >
                  {exec.primaryIntent ?? "—"}
                </td>
                <td class="py-3 pr-3 text-xs" style="color: var(--color-text);">
                  {#if exec.totalTasks != null}
                    {exec.completedTasks ?? 0}/{exec.totalTasks}
                    {#if (exec.failedTasks ?? 0) > 0}
                      <span class="text-red-500">({exec.failedTasks}✗)</span>
                    {/if}
                  {:else}
                    —
                  {/if}
                </td>
                <td
                  class="py-3 pr-3 font-mono text-xs"
                  style="color: var(--color-text-secondary);"
                >
                  {formatDuration(exec.durationMs)}
                </td>
                <td
                  class="py-3 pr-3 font-mono text-xs"
                  style="color: var(--color-text-secondary);"
                >
                  {formatCost(exec.totalCostUsd)}
                </td>
                <td
                  class="py-3 pr-3 font-mono text-xs"
                  style="color: var(--color-text-secondary);"
                  title={formatTokensTooltip(exec.totalUsage)}
                >
                  {formatTokens(exec.totalUsage)}
                  {#if (exec.retryCount ?? 0) > 0}
                    <span
                      class="ml-1 rounded bg-yellow-100 px-1 py-0.5 text-[10px] font-medium text-yellow-700"
                    >
                      ×{exec.retryCount}
                    </span>
                  {/if}
                </td>
                <td class="py-3">
                  <div class="flex items-center gap-1">
                    <!-- View Result -->
                    <form
                      method="POST"
                      action="?/viewResult"
                      use:enhance={enhanceAction(exec.id, "result")}
                    >
                      <input type="hidden" name="executionId" value={exec.id} />
                      <button
                        type="submit"
                        class="rounded border p-1.5 transition-colors disabled:opacity-50"
                        style="border-color: var(--color-border); color: var(--color-text-secondary);"
                        title="View result"
                        disabled={actionLoading?.id === exec.id &&
                          actionLoading?.mode === "result"}
                      >
                        {#if actionLoading?.id === exec.id && actionLoading?.mode === "result"}
                          <svg
                            class="h-4 w-4 animate-spin"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              class="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              stroke-width="4"
                            ></circle>
                            <path
                              class="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                            ></path>
                          </svg>
                        {:else}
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
                            <path
                              d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"
                            />
                            <circle cx="12" cy="12" r="3" />
                          </svg>
                        {/if}
                      </button>
                    </form>
                    <!-- View Sub-Steps -->
                    <form
                      method="POST"
                      action="?/viewSubSteps"
                      use:enhance={enhanceAction(exec.id, "subSteps")}
                    >
                      <input type="hidden" name="executionId" value={exec.id} />
                      <button
                        type="submit"
                        class="rounded border p-1.5 transition-colors disabled:opacity-50"
                        style="border-color: var(--color-border); color: var(--color-text-secondary);"
                        title="View sub-steps"
                        disabled={actionLoading?.id === exec.id &&
                          actionLoading?.mode === "subSteps"}
                      >
                        {#if actionLoading?.id === exec.id && actionLoading?.mode === "subSteps"}
                          <svg
                            class="h-4 w-4 animate-spin"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              class="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              stroke-width="4"
                            ></circle>
                            <path
                              class="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                            ></path>
                          </svg>
                        {:else}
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
                            <line x1="8" y1="6" x2="21" y2="6" />
                            <line x1="8" y1="12" x2="21" y2="12" />
                            <line x1="8" y1="18" x2="21" y2="18" />
                            <line x1="3" y1="6" x2="3.01" y2="6" />
                            <line x1="3" y1="12" x2="3.01" y2="12" />
                            <line x1="3" y1="18" x2="3.01" y2="18" />
                          </svg>
                        {/if}
                      </button>
                    </form>
                    <!-- View Files -->
                    <form
                      method="POST"
                      action="?/viewFiles"
                      use:enhance={enhanceAction(exec.id, "files")}
                    >
                      <input type="hidden" name="executionId" value={exec.id} />
                      <button
                        type="submit"
                        class="rounded border p-1.5 transition-colors disabled:opacity-50"
                        style="border-color: var(--color-border); color: var(--color-text-secondary);"
                        title="View files"
                        disabled={actionLoading?.id === exec.id &&
                          actionLoading?.mode === "files"}
                      >
                        {#if actionLoading?.id === exec.id && actionLoading?.mode === "files"}
                          <svg
                            class="h-4 w-4 animate-spin"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              class="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              stroke-width="4"
                            ></circle>
                            <path
                              class="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                            ></path>
                          </svg>
                        {:else}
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
                            <path
                              d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
                            />
                            <polyline points="14 2 14 8 20 8" />
                            <line x1="16" y1="13" x2="8" y2="13" />
                            <line x1="16" y1="17" x2="8" y2="17" />
                            <polyline points="10 9 9 9 8 9" />
                          </svg>
                        {/if}
                      </button>
                    </form>
                    <!-- Delete -->
                    <form
                      method="POST"
                      action="?/executionDelete"
                      use:enhance={enhanceAction(exec.id, "delete")}
                    >
                      <input type="hidden" name="executionId" value={exec.id} />
                      <button
                        type="submit"
                        class="rounded border p-1.5 transition-colors disabled:opacity-50"
                        style="border-color: var(--color-border); color: #dc2626;"
                        title="Delete execution"
                        disabled={actionLoading?.id === exec.id &&
                          actionLoading?.mode === "delete"}
                      >
                        {#if actionLoading?.id === exec.id && actionLoading?.mode === "delete"}
                          <svg
                            class="h-4 w-4 animate-spin"
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                          >
                            <circle
                              class="opacity-25"
                              cx="12"
                              cy="12"
                              r="10"
                              stroke="currentColor"
                              stroke-width="4"
                            ></circle>
                            <path
                              class="opacity-75"
                              fill="currentColor"
                              d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                            ></path>
                          </svg>
                        {:else}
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
                            <polyline points="3 6 5 6 21 6" />
                            <path
                              d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"
                            />
                          </svg>
                        {/if}
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
              <!-- Expand panel below this row -->
              {#if activePanel?.id === exec.id}
                <tr>
                  <td colspan="7" class="p-0">
                    <div
                      class="border-b px-4 py-4"
                      style="border-color: var(--color-border); background-color: var(--color-surface);"
                    >
                      <div class="mb-3 flex items-center justify-between">
                        <h3
                          class="text-sm font-semibold"
                          style="color: var(--color-text);"
                        >
                          {activePanel.mode === "result"
                            ? "Execution Result"
                            : activePanel.mode === "subSteps"
                              ? "Sub-Steps"
                              : "Files"}
                          <span
                            class="ml-2 font-mono text-xs font-normal"
                            style="color: var(--color-text-secondary);"
                          >
                            {exec.id}
                          </span>
                        </h3>
                        <div class="flex items-center gap-1">
                          {#if activePanel.mode === "result" && panelText && panelHtml}
                            <CopyDownloadActions
                              text={panelText}
                              html={panelHtml}
                              title={`Execution Result — ${activePanel.id}`}
                            />
                          {/if}
                          <button
                            onclick={closePanel}
                            class="rounded p-1 transition-colors"
                            style="color: var(--color-text-secondary);"
                            title="Close"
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
                              <line x1="18" y1="6" x2="6" y2="18" />
                              <line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                          </button>
                        </div>
                      </div>

                      {#if activePanel.mode === "result" && panelHtml}
                        <div
                          class="prose dark:prose-invert max-w-none text-sm"
                          style="color: var(--color-text);"
                        >
                          {@html panelHtml}
                        </div>
                      {:else if activePanel.mode === "subSteps"}
                        {#if subSteps.length === 0}
                          <p
                            class="text-xs italic"
                            style="color: var(--color-text-secondary);"
                          >
                            No sub-steps found.
                          </p>
                        {:else}
                          <div class="space-y-2">
                            {#each subSteps as step, index}
                              <details
                                class="rounded-lg border p-3"
                                style="border-color: var(--color-border); background-color: var(--color-bg);"
                                open={openStepIndex === index}
                              >
                                <summary
                                  class="flex cursor-pointer items-center justify-between gap-2"
                                  onclick={(event) => {
                                    event.preventDefault();
                                    openStepIndex =
                                      openStepIndex === index ? null : index;
                                  }}
                                >
                                  <span
                                    class="text-xs font-semibold"
                                    style="color: var(--color-text);"
                                  >
                                    {index + 1}. {step.title}
                                  </span>
                                  {#if step.status}
                                    <span
                                      class="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase"
                                      style="
                                        background-color: {getStatusColor(
                                        step.status,
                                      ).bg};
                                        color: {getStatusColor(step.status)
                                        .text};
                                      "
                                    >
                                      {step.status}
                                    </span>
                                  {/if}
                                </summary>
                                <div
                                  class="mt-2 space-y-2 text-xs"
                                  style="color: var(--color-text-secondary);"
                                >
                                  {#if step.isRaw && step.raw}
                                    <pre
                                      class="overflow-x-auto rounded-md p-2 text-xs"
                                      style="background-color: var(--color-bg-secondary); color: var(--color-text);">{step.raw}</pre>
                                  {:else}
                                    {#if step.result}
                                      <div>
                                        <p
                                          class="text-[10px] font-semibold uppercase tracking-wide"
                                        >
                                          Result
                                        </p>
                                        <pre
                                          class="overflow-x-auto rounded-md p-2 text-xs"
                                          style="background-color: var(--color-bg-secondary); color: var(--color-text);">{step.result}</pre>
                                      </div>
                                    {/if}
                                    {#if step.details}
                                      <div>
                                        <p
                                          class="text-[10px] font-semibold uppercase tracking-wide"
                                        >
                                          Details
                                        </p>
                                        <dl class="space-y-1">
                                          {#each formatExecutionStepDetails(step.details) as detail}
                                            <div>
                                              <dt
                                                class="text-[10px] font-medium uppercase"
                                                style="color: var(--color-text-secondary);"
                                              >
                                                {detail.key}
                                              </dt>
                                              <dd
                                                class="text-xs"
                                                style="color: var(--color-text);"
                                              >
                                                {#if detail.value == null}
                                                  —
                                                {:else if detail.isJson}
                                                  <pre
                                                    class="overflow-x-auto rounded-md p-2 text-xs"
                                                    style="background-color: var(--color-bg-secondary); color: var(--color-text);">{detail.value}</pre>
                                                {:else}
                                                  {detail.value}
                                                {/if}
                                              </dd>
                                            </div>
                                          {/each}
                                        </dl>
                                      </div>
                                    {/if}
                                  {/if}
                                </div>
                              </details>
                            {/each}
                          </div>
                          {#if subStepsRawPayload}
                            <details class="mt-3">
                              <summary
                                class="cursor-pointer text-xs font-semibold"
                                style="color: var(--color-text-secondary);"
                              >
                                Raw sub-steps payload
                              </summary>
                              <pre
                                class="mt-2 overflow-x-auto rounded-md p-2 text-xs"
                                style="background-color: var(--color-bg-secondary); color: var(--color-text);">{safeJsonStringify(
                                  subStepsRawPayload,
                                )}</pre>
                            </details>
                          {/if}
                        {/if}
                      {:else if activePanel.mode === "files"}
                        {#if artifacts.length === 0}
                          <p
                            class="text-xs italic"
                            style="color: var(--color-text-secondary);"
                          >
                            No artifacts found for this execution.
                          </p>
                        {:else}
                          <div class="space-y-2">
                            {#each artifacts as artifact, index}
                              <details
                                class="rounded-lg border p-3"
                                style="border-color: var(--color-border); background-color: var(--color-bg);"
                                open={openArtifactIndex === index}
                              >
                                <summary
                                  class="flex cursor-pointer items-center gap-2"
                                  onclick={(event) => {
                                    event.preventDefault();
                                    openArtifactIndex =
                                      openArtifactIndex === index
                                        ? null
                                        : index;
                                  }}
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
                                    style="flex-shrink: 0;"
                                  >
                                    <path
                                      d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
                                    />
                                    <polyline points="14 2 14 8 20 8" />
                                  </svg>
                                  <span
                                    class="text-xs font-semibold font-mono"
                                    style="color: var(--color-text);"
                                  >
                                    {artifact.path}
                                  </span>
                                </summary>
                                <div
                                  class="mt-2 text-xs"
                                  style="color: var(--color-text-secondary);"
                                >
                                  {#if artifact.content != null}
                                    <div class="mb-1 flex justify-end">
                                      <CopyDownloadActions
                                        text={artifact.content}
                                        html={renderMarkdown(artifact.content)}
                                        title={artifact.path}
                                        size={14}
                                      />
                                    </div>
                                    <div
                                      class="prose dark:prose-invert max-w-none text-sm"
                                      style="color: var(--color-text);"
                                    >
                                      {@html renderMarkdown(artifact.content)}
                                    </div>
                                  {:else}
                                    <p class="italic">
                                      Failed to load artifact content.
                                    </p>
                                  {/if}
                                </div>
                              </details>
                            {/each}
                          </div>
                        {/if}
                      {/if}
                    </div>
                  </td>
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
      </div>

      <!-- Mobile cards -->
      <div class="mt-4 space-y-3 sm:hidden">
        {#each executions as exec, i (exec.id ?? i)}
          <div
            class="rounded-lg border p-4"
            style="border-color: var(--color-border);"
          >
            <div class="mb-2 flex items-center justify-between">
              <span
                class="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium capitalize"
                style="
                   background-color: {getStatusColor(exec.status ?? '').bg};
                   color: {getStatusColor(exec.status ?? '').text};
                 "
                title="Started: {formatDate(exec.startedAt)}"
              >
                {exec.status ?? "unknown"}
              </span>
              {#if (exec.retryCount ?? 0) > 0}
                <span
                  class="rounded bg-yellow-100 px-1 py-0.5 text-[10px] font-medium text-yellow-700"
                >
                  ×{exec.retryCount}
                </span>
              {/if}
            </div>

            {#if exec.primaryIntent}
              <p
                class="mb-2 text-xs leading-snug"
                style="color: var(--color-text);"
              >
                {exec.primaryIntent}
              </p>
            {/if}

            <div
              class="mb-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs"
              style="color: var(--color-text-secondary);"
            >
              <span>Tasks</span>
              <span style="color: var(--color-text);">
                {#if exec.totalTasks != null}
                  {exec.completedTasks ?? 0}/{exec.totalTasks}
                  {#if (exec.failedTasks ?? 0) > 0}
                    <span class="text-red-500">({exec.failedTasks}✗)</span>
                  {/if}
                {:else}
                  —
                {/if}
              </span>
              <span>Duration</span>
              <span class="font-mono" style="color: var(--color-text);">
                {formatDuration(exec.durationMs)}
              </span>
              <span>Cost</span>
              <span class="font-mono" style="color: var(--color-text);">
                {formatCost(exec.totalCostUsd)}
              </span>
              <span>Tokens</span>
              <span
                class="font-mono"
                style="color: var(--color-text);"
                title={formatTokensTooltip(exec.totalUsage)}
              >
                {formatTokens(exec.totalUsage)}
              </span>
            </div>

            <div
              class="flex items-center gap-2 border-t pt-2"
              style="border-color: var(--color-border);"
            >
              <form
                method="POST"
                action="?/viewResult"
                use:enhance={enhanceAction(exec.id, "result")}
              >
                <input type="hidden" name="executionId" value={exec.id} />
                <button
                  type="submit"
                  class="rounded border p-1.5 transition-colors disabled:opacity-50"
                  style="border-color: var(--color-border); color: var(--color-text-secondary);"
                  title="View result"
                  disabled={actionLoading?.id === exec.id &&
                    actionLoading?.mode === "result"}
                >
                  {#if actionLoading?.id === exec.id && actionLoading?.mode === "result"}
                    <svg
                      class="h-4 w-4 animate-spin"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        class="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        stroke-width="4"
                      ></circle>
                      <path
                        class="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                      ></path>
                    </svg>
                  {:else}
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
                      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  {/if}
                </button>
              </form>
              <form
                method="POST"
                action="?/viewSubSteps"
                use:enhance={enhanceAction(exec.id, "subSteps")}
              >
                <input type="hidden" name="executionId" value={exec.id} />
                <button
                  type="submit"
                  class="rounded border p-1.5 transition-colors disabled:opacity-50"
                  style="border-color: var(--color-border); color: var(--color-text-secondary);"
                  title="View sub-steps"
                  disabled={actionLoading?.id === exec.id &&
                    actionLoading?.mode === "subSteps"}
                >
                  {#if actionLoading?.id === exec.id && actionLoading?.mode === "subSteps"}
                    <svg
                      class="h-4 w-4 animate-spin"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        class="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        stroke-width="4"
                      ></circle>
                      <path
                        class="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                      ></path>
                    </svg>
                  {:else}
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
                      <line x1="8" y1="6" x2="21" y2="6" />
                      <line x1="8" y1="12" x2="21" y2="12" />
                      <line x1="8" y1="18" x2="21" y2="18" />
                      <line x1="3" y1="6" x2="3.01" y2="6" />
                      <line x1="3" y1="12" x2="3.01" y2="12" />
                      <line x1="3" y1="18" x2="3.01" y2="18" />
                    </svg>
                  {/if}
                </button>
              </form>
              <form
                method="POST"
                action="?/viewFiles"
                use:enhance={enhanceAction(exec.id, "files")}
              >
                <input type="hidden" name="executionId" value={exec.id} />
                <button
                  type="submit"
                  class="rounded border p-1.5 transition-colors disabled:opacity-50"
                  style="border-color: var(--color-border); color: var(--color-text-secondary);"
                  title="View files"
                  disabled={actionLoading?.id === exec.id &&
                    actionLoading?.mode === "files"}
                >
                  {#if actionLoading?.id === exec.id && actionLoading?.mode === "files"}
                    <svg
                      class="h-4 w-4 animate-spin"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        class="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        stroke-width="4"
                      ></circle>
                      <path
                        class="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                      ></path>
                    </svg>
                  {:else}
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
                      <path
                        d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
                      />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                      <polyline points="10 9 9 9 8 9" />
                    </svg>
                  {/if}
                </button>
              </form>
              <form
                method="POST"
                action="?/executionDelete"
                use:enhance={enhanceAction(exec.id, "delete")}
              >
                <input type="hidden" name="executionId" value={exec.id} />
                <button
                  type="submit"
                  class="rounded border p-1.5 transition-colors disabled:opacity-50"
                  style="border-color: var(--color-border); color: #dc2626;"
                  title="Delete execution"
                  disabled={actionLoading?.id === exec.id &&
                    actionLoading?.mode === "delete"}
                >
                  {#if actionLoading?.id === exec.id && actionLoading?.mode === "delete"}
                    <svg
                      class="h-4 w-4 animate-spin"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        class="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        stroke-width="4"
                      ></circle>
                      <path
                        class="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                      ></path>
                    </svg>
                  {:else}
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
                      <polyline points="3 6 5 6 21 6" />
                      <path
                        d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"
                      />
                    </svg>
                  {/if}
                </button>
              </form>
            </div>

            <!-- Mobile panel -->
            {#if activePanel?.id === exec.id}
              <div
                class="mt-3 border-t pt-3"
                style="border-color: var(--color-border);"
              >
                <div class="mb-2 flex items-center justify-between">
                  <h3
                    class="text-xs font-semibold"
                    style="color: var(--color-text);"
                  >
                    {activePanel.mode === "result"
                      ? "Execution Result"
                      : activePanel.mode === "subSteps"
                        ? "Sub-Steps"
                        : "Files"}
                  </h3>
                  <div class="flex items-center gap-1">
                    {#if activePanel.mode === "result" && panelText && panelHtml}
                      <CopyDownloadActions
                        text={panelText}
                        html={panelHtml}
                        title={`Execution Result — ${activePanel.id}`}
                        size={14}
                      />
                    {/if}
                    <button
                      onclick={closePanel}
                      class="rounded p-1 transition-colors"
                      style="color: var(--color-text-secondary);"
                      title="Close"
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
                  </div>
                </div>

                {#if activePanel.mode === "result" && panelHtml}
                  <div
                    class="prose dark:prose-invert max-w-none text-sm"
                    style="color: var(--color-text);"
                  >
                    {@html panelHtml}
                  </div>
                {:else if activePanel.mode === "subSteps"}
                  {#if subSteps.length === 0}
                    <p
                      class="text-xs italic"
                      style="color: var(--color-text-secondary);"
                    >
                      No sub-steps found.
                    </p>
                  {:else}
                    <div class="space-y-2">
                      {#each subSteps as step, index}
                        <details
                          class="rounded-lg border p-3"
                          style="border-color: var(--color-border); background-color: var(--color-bg);"
                          open={openStepIndex === index}
                        >
                          <summary
                            class="flex cursor-pointer items-center justify-between gap-2"
                            onclick={(event) => {
                              event.preventDefault();
                              openStepIndex =
                                openStepIndex === index ? null : index;
                            }}
                          >
                            <span
                              class="text-xs font-semibold"
                              style="color: var(--color-text);"
                            >
                              {index + 1}. {step.title}
                            </span>
                            {#if step.status}
                              <span
                                class="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase"
                                style="
                                  background-color: {getStatusColor(step.status)
                                  .bg};
                                  color: {getStatusColor(step.status).text};
                                "
                              >
                                {step.status}
                              </span>
                            {/if}
                          </summary>
                          <div
                            class="mt-2 space-y-2 text-xs"
                            style="color: var(--color-text-secondary);"
                          >
                            {#if step.isRaw && step.raw}
                              <pre
                                class="overflow-x-auto rounded-md p-2 text-xs"
                                style="background-color: var(--color-bg-secondary); color: var(--color-text);">{step.raw}</pre>
                            {:else}
                              {#if step.result}
                                <div>
                                  <p
                                    class="text-[10px] font-semibold uppercase tracking-wide"
                                  >
                                    Result
                                  </p>
                                  <pre
                                    class="overflow-x-auto rounded-md p-2 text-xs"
                                    style="background-color: var(--color-bg-secondary); color: var(--color-text);">{step.result}</pre>
                                </div>
                              {/if}
                              {#if step.details}
                                <div>
                                  <p
                                    class="text-[10px] font-semibold uppercase tracking-wide"
                                  >
                                    Details
                                  </p>
                                  <dl class="space-y-1">
                                    {#each formatExecutionStepDetails(step.details) as detail}
                                      <div>
                                        <dt
                                          class="text-[10px] font-medium uppercase"
                                          style="color: var(--color-text-secondary);"
                                        >
                                          {detail.key}
                                        </dt>
                                        <dd
                                          class="text-xs"
                                          style="color: var(--color-text);"
                                        >
                                          {#if detail.value == null}
                                            —
                                          {:else if detail.isJson}
                                            <pre
                                              class="overflow-x-auto rounded-md p-2 text-xs"
                                              style="background-color: var(--color-bg-secondary); color: var(--color-text);">{detail.value}</pre>
                                          {:else}
                                            {detail.value}
                                          {/if}
                                        </dd>
                                      </div>
                                    {/each}
                                  </dl>
                                </div>
                              {/if}
                            {/if}
                          </div>
                        </details>
                      {/each}
                    </div>
                    {#if subStepsRawPayload}
                      <details class="mt-3">
                        <summary
                          class="cursor-pointer text-xs font-semibold"
                          style="color: var(--color-text-secondary);"
                        >
                          Raw sub-steps payload
                        </summary>
                        <pre
                          class="mt-2 overflow-x-auto rounded-md p-2 text-xs"
                          style="background-color: var(--color-bg-secondary); color: var(--color-text);">{safeJsonStringify(
                            subStepsRawPayload,
                          )}</pre>
                      </details>
                    {/if}
                  {/if}
                {:else if activePanel.mode === "files"}
                  {#if artifacts.length === 0}
                    <p
                      class="text-xs italic"
                      style="color: var(--color-text-secondary);"
                    >
                      No artifacts found for this execution.
                    </p>
                  {:else}
                    <div class="space-y-2">
                      {#each artifacts as artifact, index}
                        <details
                          class="rounded-lg border p-3"
                          style="border-color: var(--color-border); background-color: var(--color-bg);"
                          open={openArtifactIndex === index}
                        >
                          <summary
                            class="flex cursor-pointer items-center gap-2"
                            onclick={(event) => {
                              event.preventDefault();
                              openArtifactIndex =
                                openArtifactIndex === index ? null : index;
                            }}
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
                              style="flex-shrink: 0;"
                            >
                              <path
                                d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
                              />
                              <polyline points="14 2 14 8 20 8" />
                            </svg>
                            <span
                              class="text-xs font-semibold font-mono"
                              style="color: var(--color-text);"
                            >
                              {artifact.path}
                            </span>
                          </summary>
                          <div
                            class="mt-2 text-xs"
                            style="color: var(--color-text-secondary);"
                          >
                            {#if artifact.content != null}
                              <div class="mb-1 flex justify-end">
                                <CopyDownloadActions
                                  text={artifact.content}
                                  html={renderMarkdown(artifact.content)}
                                  title={artifact.path}
                                  size={14}
                                />
                              </div>
                              <div
                                class="prose dark:prose-invert max-w-none text-sm"
                                style="color: var(--color-text);"
                              >
                                {@html renderMarkdown(artifact.content)}
                              </div>
                            {:else}
                              <p class="italic">
                                Failed to load artifact content.
                              </p>
                            {/if}
                          </div>
                        </details>
                      {/each}
                    </div>
                  {/if}
                {/if}
              </div>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>
</section>
