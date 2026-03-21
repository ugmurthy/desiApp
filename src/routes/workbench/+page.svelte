<script lang="ts">
  import { enhance } from "$app/forms";
  import { goto, invalidateAll } from "$app/navigation";
  import { CopyDownloadActions, Tooltip } from "$lib/components";
  import { toastStore } from "$lib/stores/toast";
  import { convertLocalCronToUtcForSubmission } from "$lib/utils/cron-display";
  import {
    parseSSEEvents,
    renderMarkdown,
  } from "$lib/utils/plan-metadata.svelte";

  interface ExecutionView {
    id: string;
    status?: string;
    startedAt?: string;
    durationMs?: number;
    totalCostUsd?: number;
    synthesisResult?: unknown;
    synthesis_result?: unknown;
    result?: unknown;
    finalResult?: unknown;
    final_result?: unknown;
    output?: unknown;
    response?: unknown;
    totalUsage?: { totalTokens?: number };
    total_usage?: { totalTokens?: number; total_tokens?: number };
  }

  interface ArtifactView {
    path: string;
    content: string | null;
  }

  interface TraceStepView {
    title: string;
    status: string | null;
    result: string | null;
    details: Record<string, unknown> | null;
  }

  type StreamStatus = "idle" | "connecting" | "open" | "closed" | "error";
  type ResultTab = "synthesis" | "artifacts" | "trace";

  const MAX_FILES = 5;
  const EXECUTION_BOOTSTRAP_INTERVAL_MS = 2000;
  const MAX_EXECUTION_BOOTSTRAP_ATTEMPTS = 15;
  const STREAM_RETRY_DELAY_MS = 1500;
  const MAX_STREAM_RETRY_ATTEMPTS = 6;
  const STREAM_RETRYABLE_HTTP_STATUSES = new Set([
    404, 409, 425, 429, 502, 503, 504,
  ]);

  let { data, form } = $props();

  let goalText = $state("");
  let clarificationResponse = $state("");
  let selectedFiles = $state<File[]>([]);
  let selectedAgentName = $state("DecomposerV8");
  let provider = $state("");
  let model = $state("");
  let showAdvanced = $state(false);
  let showScheduleInput = $state(false);
  let localCronSchedule = $state("");
  let localTimeZone = $state("UTC");
  let localUtcOffsetMinutes = $state(0);

  let currentDagId = $state<string | null>(null);
  let clarificationQuery = $state<string | null>(null);
  let clarificationGoalText = $state("");

  let streamExecutionId = $state<string | null>(null);
  let streamStatus = $state<StreamStatus>("idle");
  let streamEvents = $state<
    {
      id: number;
      timestamp: string;
      type: string;
      data: string;
      summary: string;
    }[]
  >([]);
  let streamAbort: AbortController | null = null;
  let submitAbort: AbortController | null = null;

  let activeTab = $state<ResultTab>("synthesis");
  let artifactsByExecution = $state<Record<string, ArtifactView[]>>({});
  let traceByExecution = $state<Record<string, TraceStepView[]>>({});

  let isSubmittingTask = $state(false);
  let isSubmittingClarification = $state(false);
  let isLoadingArtifacts = $state(false);
  let isLoadingTrace = $state(false);
  let formError = $state<string | null>(null);
  let executionBootstrapAttempts = $state(0);
  let executionBootstrapDagId = $state<string | null>(null);

  let fileInput = $state<HTMLInputElement | null>(null);
  let artifactForm = $state<HTMLFormElement | null>(null);
  let traceForm = $state<HTMLFormElement | null>(null);
  let lastHandledFormKey = $state<string | null>(null);
  let eventsExpanded = $state(false);
  let eventFormat = $state<"json" | "text">("text");

  let agentNames = $derived((data.agentNames ?? []) as string[]);
  let pageError = $derived((data.error as string | null) ?? null);

  function toTimestamp(value: unknown): number {
    if (typeof value !== "string") return 0;
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  let executions = $derived.by(() => {
    const list = [...(((data.executions ?? []) as ExecutionView[]) ?? [])];
    list.sort((a, b) => toTimestamp(b.startedAt) - toTimestamp(a.startedAt));
    return list;
  });

  let latestExecution = $derived(executions[0] ?? null);
  let isClarificationMode = $derived(
    Boolean(currentDagId && clarificationQuery),
  );
  let hasStream = $derived(streamStatus !== "idle" || streamEvents.length > 0);

  let currentArtifacts = $derived.by(() => {
    const executionId = latestExecution?.id;
    if (!executionId) return [];
    return artifactsByExecution[executionId] ?? [];
  });
  let currentTrace = $derived.by(() => {
    const executionId = latestExecution?.id;
    if (!executionId) return [];
    return traceByExecution[executionId] ?? [];
  });

  let resultMarkdown = $derived.by(() => {
    if (!latestExecution) return "*No execution yet.*";
    const synthesis =
      latestExecution.synthesisResult ??
      latestExecution.synthesis_result ??
      null;
    const finalResult =
      latestExecution.result ??
      latestExecution.finalResult ??
      latestExecution.final_result ??
      latestExecution.output ??
      latestExecution.response ??
      null;
    const sections: string[] = [];
    if (synthesis != null) {
      const content =
        typeof synthesis === "string"
          ? synthesis
          : `\n\`\`\`json\n${safeJsonStringify(synthesis)}\n\`\`\`\n`;
      sections.push(`## Synthesis\n\n${content}`);
    }
    if (finalResult != null) {
      const content =
        typeof finalResult === "string"
          ? finalResult
          : `\n\`\`\`json\n${safeJsonStringify(finalResult)}\n\`\`\`\n`;
      sections.push(`## Final Result\n\n${content}`);
    }
    if (sections.length === 0)
      sections.push(
        "*Execution finished but no synthesis payload was returned.*",
      );
    return sections.join("\n\n");
  });

  let resultHtml = $derived(renderMarkdown(resultMarkdown));

  const streamLabels: Record<
    StreamStatus,
    { label: string; icon: string; color: string }
  > = {
    idle: { label: "Ready", icon: "○", color: "#94a3b8" },
    connecting: { label: "Connecting...", icon: "◌", color: "#f59e0b" },
    open: { label: "Streaming", icon: "●", color: "#10b981" },
    closed: { label: "Complete", icon: "✓", color: "#6b7280" },
    error: { label: "Error", icon: "✕", color: "#ef4444" },
  };
  let streamLabel = $derived(streamLabels[streamStatus]);

  const executionStatusBadges: Record<string, { bg: string; text: string }> = {
    pending: { bg: "#fef3c7", text: "#92400e" },
    running: { bg: "#dbeafe", text: "#1e40af" },
    waiting: { bg: "#fef3c7", text: "#92400e" },
    completed: { bg: "#d1fae5", text: "#065f46" },
    success: { bg: "#d1fae5", text: "#065f46" },
    failed: { bg: "#fee2e2", text: "#991b1b" },
    cancelled: { bg: "#fee2e2", text: "#991b1b" },
    suspended: { bg: "#fef3c7", text: "#92400e" },
  };

  function safeJsonStringify(value: unknown): string {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return '"[unserializable]"';
    }
  }
  function normalizeStatus(status: string | undefined): string {
    return (status ?? "unknown").toLowerCase();
  }
  function getExecutionBadge(status: string | undefined): {
    bg: string;
    text: string;
  } {
    return (
      executionStatusBadges[normalizeStatus(status)] ?? {
        bg: "#f1f5f9",
        text: "#64748b",
      }
    );
  }
  function formatDate(value: string | undefined): string {
    if (!value) return "—";
    try {
      return new Date(value).toLocaleString();
    } catch {
      return value;
    }
  }
  function formatDuration(ms: number | undefined): string {
    if (ms == null) return "—";
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const mins = Math.floor(ms / 60000);
    const secs = Math.round((ms % 60000) / 1000);
    return `${mins}m ${secs}s`;
  }
  function formatCost(cost: number | undefined): string {
    if (typeof cost !== "number" || Number.isNaN(cost)) return "—";
    return `$${cost.toFixed(4)}`;
  }
  function getTokenCount(execution: ExecutionView | null): string {
    if (!execution) return "—";
    const total =
      execution.totalUsage?.totalTokens ??
      execution.total_usage?.totalTokens ??
      execution.total_usage?.total_tokens;
    if (typeof total !== "number") return "—";
    return total.toLocaleString();
  }
  const TOOL_ICONS: Record<string, string> = {
    writeFile: "📄",
    readFile: "📖",
    inference: "✨",
    webSearch: "🔎",
    fetchURLs: "🌐",
    fetchPage: "🌐",
    readEmail: "📧",
    sendEmail: "✉️",
    default: "🛠️",
  };
  function extractDomain(url: string): string {
    try {
      const u = new URL(url);
      return u.host + u.pathname;
    } catch {
      return url;
    }
  }
  function fitLine(s: string, max = 80): string {
    return s.length <= max ? s : s.slice(0, max - 1) + "…";
  }

  function extractEventSummary(_sseType: string, raw: string): string {
    // The backend sends the full ExecutionEvent as the SSE data payload
    // (no SSE `event:` line), so _sseType is always 'message'.
    // Parse the ExecutionEvent to get the real type and nested data.
    let envelope: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === "object" && parsed !== null)
        envelope = parsed as Record<string, unknown>;
    } catch {
      /* not JSON */
    }

    const type = (envelope.type as string) ?? _sseType;
    const d = (
      typeof envelope.data === "object" && envelope.data !== null
        ? envelope.data
        : {}
    ) as Record<string, unknown>;
    const err = (
      typeof envelope.error === "object" && envelope.error !== null
        ? envelope.error
        : {}
    ) as Record<string, unknown>;
    const icon = TOOL_ICONS[(d.tool as string) ?? ""] ?? TOOL_ICONS.default;
    switch (type) {
      case "execution:started":
        return `🚀 Execution started (${d.total ?? "?"} tasks)`;
      case "execution:completed":
        return fitLine(
          `🏁 ${d.status ?? "done"} — ${d.completedTasks ?? 0} done, ${d.failedTasks ?? 0} failed (${(((d.durationMs as number) ?? 0) / 1000).toFixed(1)}s)`,
        );
      case "execution:failed":
        return fitLine(
          `💥 Execution failed — ${(err.message as string) ?? ""}`,
        );
      case "execution:suspended":
        return `⏸️ Execution suspended`;
      case "execution:wave_started":
        return `🌊 Wave ${d.wave ?? "?"} ── ${d.parallel ?? "?"} task${(d.parallel as number) > 1 ? "s" : ""} in parallel`;
      case "execution:wave_completed":
        return fitLine(
          `🌊 Wave ${d.wave ?? "?"} done ── ${d.completedTasks ?? "?"}/${d.totalTasks ?? "?"} tasks (${(((d.durationMs as number) ?? 0) / 1000).toFixed(1)}s)`,
        );
      case "execution:task_started": {
        //const icon = TOOL_ICONS[(d.tool as string) ?? ''] ?? TOOL_ICONS.default;
        const desc = (d.thought ?? d.description ?? d.tool ?? "") as string;
        return fitLine(`${icon} 🔄 ${d.taskId ?? ""} ${desc}`);
      }
      case "execution:task_progress": {
        const msg = (d.message ?? "") as string;
        const urlMatch = msg.match(
          /url["']?\s*:\s*["']?(https?:\/\/[^\s"'}\]]+)/i,
        );
        const progressMsg = urlMatch
          ? `Fetching ${extractDomain(urlMatch[1])}`
          : msg;
        return fitLine(`${icon} 🔄 ${d.taskId ?? ""} ${progressMsg}`);
      }
      case "execution:task_completed":
        return `${icon} ✅ ${d.taskId ?? ""} completed (${(((d.durationMs as number) ?? 0) / 1000).toFixed(1)}s)`;
      case "execution:task_failed":
        return fitLine(
          `❌ ✘ ${d.taskId ?? ""} failed: ${(err.message as string) ?? ""}`,
        );
      case "execution:synthesis_started":
        return "🧪 🔄 Synthesising final result…";
      case "execution:synthesis_completed":
        return `🧪 ✅ Synthesis done (${(((d.durationMs as number) ?? 0) / 1000).toFixed(1)}s)`;
      default: {
        const label = (d.message ?? d.description ?? "") as string;
        return label ? fitLine(label) : type;
      }
    }
  }
  function shouldRetryStreamStatus(status: number): boolean {
    return STREAM_RETRYABLE_HTTP_STATUSES.has(status);
  }
  function waitForRetry(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timeout);
        resolve();
      };
      signal.addEventListener("abort", onAbort, { once: true });
    });
  }
  function resetSelectedFiles(): void {
    selectedFiles = [];
    if (fileInput) fileInput.value = "";
  }
  function clearDraft(): void {
    goalText = "";
    provider = "";
    model = "";
    localCronSchedule = "";
    showScheduleInput = false;
    resetSelectedFiles();
  }
  function openFilePicker(): void {
    fileInput?.click();
  }
  function handleFileSelection(event: Event): void {
    const input = event.currentTarget as HTMLInputElement;
    const incoming = Array.from(input.files ?? []);
    if (incoming.length === 0) return;
    const existingKeys = new Set(
      selectedFiles.map((f) => `${f.name}-${f.size}-${f.lastModified}`),
    );
    for (const file of incoming) {
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      if (existingKeys.has(key)) continue;
      selectedFiles = [...selectedFiles, file].slice(0, MAX_FILES);
      existingKeys.add(key);
    }
    if (selectedFiles.length >= MAX_FILES)
      toastStore.addToast({
        variant: "error",
        title: `Only ${MAX_FILES} files allowed`,
      });
    input.value = "";
  }
  function removeFile(index: number): void {
    selectedFiles = selectedFiles.filter((_, i) => i !== index);
  }
  function parseTraceSteps(payload: Record<string, unknown>): TraceStepView[] {
    const rawSteps =
      (payload.sub_steps as unknown[]) ??
      (payload.subSteps as unknown[]) ??
      (payload.steps as unknown[]) ??
      [];
    if (!Array.isArray(rawSteps)) return [];
    return rawSteps.map((step, index) => {
      if (!step || typeof step !== "object")
        return {
          title: `Step ${index + 1}`,
          status: null,
          result: typeof step === "string" ? step : safeJsonStringify(step),
          details: null,
        };
      const record = step as Record<string, unknown>;
      const title =
        (record.description as string) ??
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
      const details = { ...record };
      delete details.result;
      delete details.finalResult;
      delete details.final_result;
      delete details.output;
      delete details.response;
      return {
        title,
        status,
        result:
          result == null
            ? null
            : typeof result === "string"
              ? result
              : safeJsonStringify(result),
        details: Object.keys(details).length > 0 ? details : null,
      };
    });
  }
  function openResultsTab(tab: ResultTab): void {
    activeTab = tab;
    if (tab === "artifacts") requestArtifacts();
    if (tab === "trace") requestTrace();
  }
  function requestArtifacts(): void {
    const executionId = latestExecution?.id;
    if (!executionId || isLoadingArtifacts) return;
    if (artifactsByExecution[executionId]) return;
    artifactForm?.requestSubmit();
  }
  function requestTrace(): void {
    const executionId = latestExecution?.id;
    if (!executionId || isLoadingTrace) return;
    if (traceByExecution[executionId]) return;
    traceForm?.requestSubmit();
  }

  // All the same effects from workbench
  $effect(() => {
    if (agentNames.length === 0) return;
    if (!agentNames.includes(selectedAgentName))
      selectedAgentName = agentNames[0] ?? "DecomposerV8";
  });
  $effect(() => {
    if (typeof window === "undefined") return;
    localTimeZone =
      Intl.DateTimeFormat().resolvedOptions().timeZone || "Local time";
    localUtcOffsetMinutes = -new Date().getTimezoneOffset();
  });
  $effect(() => {
    currentDagId = (data.dagId as string | null) ?? null;
    clarificationQuery = (data.clarificationQuery as string | null) ?? null;
    clarificationGoalText = (data.clarificationGoalText as string) ?? "";
  });
  $effect(() => {
    const incomingExecutionId =
      (data.activeExecutionId as string | null) ?? null;
    if (!streamExecutionId && incomingExecutionId) {
      streamExecutionId = incomingExecutionId;
      executionBootstrapAttempts = 0;
    }
  });
  $effect(() => {
    if (typeof window === "undefined") return;
    if (!currentDagId || streamExecutionId || isClarificationMode) {
      executionBootstrapDagId = null;
      executionBootstrapAttempts = 0;
      return;
    }
    if (executionBootstrapDagId !== currentDagId) {
      executionBootstrapDagId = currentDagId;
      executionBootstrapAttempts = 0;
    }
    if (executionBootstrapAttempts >= MAX_EXECUTION_BOOTSTRAP_ATTEMPTS) return;
    const timer = window.setTimeout(async () => {
      executionBootstrapAttempts += 1;
      await invalidateAll();
    }, EXECUTION_BOOTSTRAP_INTERVAL_MS);
    return () => {
      window.clearTimeout(timer);
    };
  });
  $effect(() => {
    if (!form) return;
    const incoming = form as {
      action?: string;
      status?: string;
      dagId?: string | null;
      executionId?: string | null;
      clarificationQuery?: string | null;
      artifacts?: ArtifactView[];
      payload?: Record<string, unknown>;
      error?: string;
    };
    const key = `${incoming.action ?? "none"}:${incoming.status ?? "none"}:${incoming.dagId ?? ""}:${incoming.executionId ?? ""}:${incoming.error ?? ""}`;
    if (lastHandledFormKey === key) return;
    lastHandledFormKey = key;
    if (incoming.error) {
      isSubmittingTask = false;
      isSubmittingClarification = false;
      isLoadingArtifacts = false;
      isLoadingTrace = false;
      formError = incoming.error;
      toastStore.addToast({ variant: "error", title: incoming.error });
      return;
    }
    if (
      incoming.action === "createExecute" ||
      incoming.action === "resumeClarification"
    ) {
      isSubmittingTask = false;
      isSubmittingClarification = false;
      formError = null;
      if (incoming.action === "createExecute") clearDraft();
      if (incoming.dagId) {
        currentDagId = incoming.dagId;
        goto(`/workbench?dagId=${encodeURIComponent(incoming.dagId)}`, {
          replaceState: true,
          noScroll: true,
          keepFocus: true,
        });
      }
      clarificationQuery = incoming.clarificationQuery ?? null;
      if (incoming.executionId) {
        streamExecutionId = incoming.executionId;
        activeTab = "synthesis";
        executionBootstrapAttempts = 0;
      } else if (incoming.dagId && !incoming.clarificationQuery)
        void invalidateAll();
      if (incoming.status === "success" && !incoming.executionId)
        invalidateAll();
      toastStore.addToast({
        variant: "success",
        title:
          incoming.action === "resumeClarification"
            ? "Clarification submitted"
            : "Task submitted",
      });
    }
    if (incoming.action === "viewArtifacts" && incoming.executionId) {
      artifactsByExecution = {
        ...artifactsByExecution,
        [incoming.executionId]: incoming.artifacts ?? [],
      };
      isLoadingArtifacts = false;
    }
    if (incoming.action === "viewTrace" && incoming.executionId) {
      const parsed = incoming.payload ? parseTraceSteps(incoming.payload) : [];
      traceByExecution = {
        ...traceByExecution,
        [incoming.executionId]: parsed,
      };
      isLoadingTrace = false;
    }
  });
  $effect(() => {
    if (typeof window === "undefined") return;
    if (!streamExecutionId) {
      streamStatus = "idle";
      streamEvents = [];
      if (streamAbort) {
        streamAbort.abort();
        streamAbort = null;
      }
      return;
    }
    if (streamAbort) {
      streamAbort.abort();
      streamAbort = null;
    }
    const controller = new AbortController();
    streamAbort = controller;
    streamStatus = "connecting";
    streamEvents = [];
    const url = `/api/v2/executions/${streamExecutionId}/events?format=${eventFormat}`;
    (async () => {
      let streamAttempt = 0;
      while (!controller.signal.aborted) {
        try {
          const response = await fetch(url, { signal: controller.signal });
          if (!response.ok || !response.body) {
            const retryable = shouldRetryStreamStatus(response.status);
            if (retryable && streamAttempt < MAX_STREAM_RETRY_ATTEMPTS) {
              streamAttempt += 1;
              streamStatus = "connecting";
              await waitForRetry(STREAM_RETRY_DELAY_MS, controller.signal);
              continue;
            }
            if (retryable) {
              streamStatus = "closed";
              await invalidateAll();
              return;
            }
            streamStatus = "error";
            streamExecutionId = null;
            await invalidateAll();
            return;
          }
          streamStatus = "open";
          streamAttempt = 0;
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let sseBuffer = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value, { stream: true });
            const { events, remaining } = parseSSEEvents(chunk, sseBuffer);
            sseBuffer = remaining;
            for (const event of events) {
              let formatted = event.data;
              let realType = event.type;
              try {
                const parsed = JSON.parse(event.data);
                formatted = JSON.stringify(parsed, null, 2);
                if (
                  typeof parsed === "object" &&
                  parsed !== null &&
                  typeof parsed.type === "string"
                ) {
                  realType = parsed.type;
                }
              } catch {
                formatted = event.data;
              }
              const summary = extractEventSummary(event.type, event.data);
              streamEvents = [
                {
                  id: streamEvents.length + 1,
                  timestamp: new Date().toLocaleTimeString(),
                  type: realType,
                  data: formatted,
                  summary,
                },
                ...streamEvents,
              ].slice(0, 50);
            }
          }
          streamStatus = "closed";
          await invalidateAll();
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            streamStatus = "closed";
            return;
          }
          if (streamAttempt < MAX_STREAM_RETRY_ATTEMPTS) {
            streamAttempt += 1;
            streamStatus = "connecting";
            await waitForRetry(STREAM_RETRY_DELAY_MS, controller.signal);
            continue;
          }
          streamStatus = "closed";
          await invalidateAll();
          return;
        }
      }
    })();
    return () => {
      controller.abort();
      if (streamAbort === controller) streamAbort = null;
    };
  });
</script>

<div class="wb2-root">
  <!-- Top Bar -->
  <div class="wb2-topbar">
    <div class="flex items-center gap-3">
      <h1 class="text-xl font-bold sm:text-2xl" style="color: var(--color-text);">
        Workbench
      </h1>
      <span
        class="flex items-center gap-1.5 text-xs font-mono"
        style="color: {streamLabel.color};"
      >
        {streamLabel.icon}
        {streamLabel.label}
      </span>
    </div>
    <div class="flex items-center gap-3">
      {#if currentDagId}
        <a
          href="/runs/{currentDagId}"
          class="text-sm font-medium"
          style="color: var(--color-primary);">History →</a
        >
      {/if}
      <a href="/plans" class="text-sm" style="color: var(--color-text-secondary);">Plans</a>
    </div>
  </div>

  <!-- Timeline -->
  <div class="wb2-timeline">
    {#if pageError}
      <div class="wb2-card" style="border-color: #fca5a5;">
        <p class="text-sm" style="color: #dc2626;">{pageError}</p>
      </div>
    {/if}

    {#if !latestExecution && !hasStream && !isClarificationMode}
      <div class="wb2-empty-state">
        <p class="text-2xl font-bold sm:text-3xl" style="color: var(--color-text-secondary);">
          What would you like to do?
        </p>
        <p class="mt-2 text-sm" style="color: var(--color-text-secondary);">
          Describe a task below to get started.
        </p>
      </div>
    {/if}

    <!-- Clarification Card -->
    {#if isClarificationMode}
      <div class="wb2-clarification-card">
        <p
          class="mb-1 text-xs font-semibold uppercase tracking-wider"
          style="color: #92400e;"
        >
          Clarification Needed
        </p>
        <p class="text-sm leading-relaxed" style="color: #78350f;">
          {clarificationQuery}
        </p>
        {#if clarificationGoalText}
          <p class="font-mono mt-2 text-xs" style="color: #a16207;">
            {clarificationGoalText}
          </p>
        {/if}
      </div>
    {/if}

    <!-- Live Events Section -->
    {#if hasStream}
      <div class="wb2-card">
        <div class="mb-3 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <p class="text-sm font-semibold">Live Events</p>
            <span class="font-mono text-xs" style="color: var(--color-text-secondary);"
              >{streamEvents.length}</span
            >
            <select
              class="font-mono rounded border px-1 py-0.5 text-xs"
              style="background: #27272a; border-color: #3f3f46; color: #d4d4d8;"
              bind:value={eventFormat}
            >
              <option value="json">JSON</option>
              <option value="text">Text</option>
            </select>
          </div>
          <button
            type="button"
            class="wb2-icon-btn"
            onclick={() => {
              eventsExpanded = !eventsExpanded;
            }}
            aria-label="Toggle events"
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
              {#if eventsExpanded}
                <path d="m18 15-6-6-6 6" />
              {:else}
                <path d="m6 9 6 6 6-6" />
              {/if}
            </svg>
          </button>
        </div>
        {#if eventsExpanded}
          <div class="max-h-96 space-y-1 overflow-y-auto">
            {#each streamEvents as event}
              <details
                class="wb2-event-bubble"
                style="display: block; cursor: pointer;"
              >
                <summary class="flex items-center gap-2">
                  <span class="font-mono text-[0.65rem]" style="color: var(--color-text-secondary);"
                    >{event.timestamp}</span
                  >
                  <span class="text-[0.7rem]" style="color: var(--color-text-secondary);"
                    >{event.summary}</span
                  >
                </summary>
                <pre
                  class="font-mono mt-1 max-h-32 overflow-auto text-[0.65rem]"
                  style="color: var(--color-text-secondary); white-space: pre-wrap; word-break: break-all;">{event.data}</pre>
              </details>
            {/each}
          </div>
        {:else}
          <div class="flex flex-wrap">
            {#each streamEvents.slice(0, 8) as event}
              <div class="wb2-event-bubble">
                <span class="font-mono text-[0.65rem]" style="color: var(--color-text-secondary);"
                  >{event.timestamp}</span
                >
                <span
                  class="text-[0.7rem]"
                  style="color: #d4d4d8; max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;"
                  >{event.summary}</span
                >
              </div>
            {/each}
            {#if streamEvents.length > 8}
              <button
                type="button"
                class="wb2-event-bubble"
                style="cursor: pointer; color: #6366f1;"
                onclick={() => {
                  eventsExpanded = true;
                }}
              >
                +{streamEvents.length - 8} more
              </button>
            {/if}
          </div>
        {/if}
      </div>
    {/if}

    <!-- Results Section -->
    {#if latestExecution}
      <div class="wb2-card">
        <!-- Status bar -->
        <div class="mb-4 flex flex-wrap items-center gap-3">
          <span
            class="wb2-pill"
            style="background: {getExecutionBadge(latestExecution.status)
              .bg}; color: {getExecutionBadge(latestExecution.status).text};"
          >
            {latestExecution.status ?? "unknown"}
          </span>
          <span class="text-xs" style="color: var(--color-text-secondary);"
            >{formatDate(latestExecution.startedAt)}</span
          >
          <span class="font-mono text-xs" style="color: var(--color-text-secondary);"
            >⏱ {formatDuration(latestExecution.durationMs)}</span
          >
          <span class="font-mono text-xs" style="color: var(--color-text-secondary);"
            >💰 {formatCost(latestExecution.totalCostUsd)}</span
          >
          <span class="font-mono text-xs" style="color: var(--color-text-secondary);"
            >🔤 {getTokenCount(latestExecution)}</span
          >
        </div>

        <!-- Tabs -->
        <div class="mb-4 flex items-center gap-1">
          <button
            type="button"
            class="wb2-tab"
            class:active={activeTab === "synthesis"}
            onclick={() => openResultsTab("synthesis")}
          >
            Synthesis
          </button>
          <button
            type="button"
            class="wb2-tab"
            class:active={activeTab === "artifacts"}
            onclick={() => openResultsTab("artifacts")}
          >
            Artifacts
          </button>
          <button
            type="button"
            class="wb2-tab"
            class:active={activeTab === "trace"}
            onclick={() => openResultsTab("trace")}
          >
            Trace
          </button>
        </div>

        <!-- Tab content -->
        {#if activeTab === "synthesis"}
          <div class="wb2-prose text-sm">
            {@html resultHtml}
          </div>
          <div class="mt-4 flex justify-end">
            <CopyDownloadActions
              text={resultMarkdown}
              html={resultHtml}
              title="Result"
            />
          </div>
        {/if}

        {#if activeTab === "artifacts"}
          {#if isLoadingArtifacts}
            <p class="text-sm" style="color: var(--color-text-secondary);">Loading artifacts...</p>
          {:else if currentArtifacts.length === 0}
            <p class="text-sm" style="color: var(--color-text-secondary);">No artifacts found.</p>
          {:else}
            <div class="space-y-3">
              {#each currentArtifacts as artifact}
                <div
                  style="background: var(--color-bg-secondary); border-radius: 12px; border: 1px solid var(--color-border); overflow: hidden;"
                >
                  <div
                    class="font-mono px-4 py-2 text-xs font-medium"
                    style="color: var(--color-primary); border-bottom: 1px solid var(--color-border);"
                  >
                    {artifact.path}
                  </div>
                  {#if artifact.content}
                    <pre
                      class="font-mono max-h-64 overflow-auto p-4 text-xs"
                      style="color: var(--color-text);">{artifact.content}</pre>
                  {:else}
                    <p class="p-4 text-xs" style="color: var(--color-text-secondary);">
                      Content unavailable
                    </p>
                  {/if}
                </div>
              {/each}
            </div>
          {/if}
        {/if}

        {#if activeTab === "trace"}
          {#if isLoadingTrace}
            <p class="text-sm" style="color: var(--color-text-secondary);">Loading trace...</p>
          {:else if currentTrace.length === 0}
            <p class="text-sm" style="color: var(--color-text-secondary);">No trace steps.</p>
          {:else}
            <div class="space-y-2">
              {#each currentTrace as step, i}
                <div class="flex items-start gap-3">
                  <div
                    class="flex flex-col items-center"
                    style="padding-top: 4px;"
                  >
                    <div
                      style="width: 8px; height: 8px; border-radius: 50%; background: {step.status ===
                        'completed' || step.status === 'success'
                        ? '#10b981'
                        : step.status === 'failed'
                          ? '#ef4444'
                          : '#d4d4d8'};"
                    ></div>
                    {#if i < currentTrace.length - 1}
                      <div
                        style="width: 1px; height: 100%; min-height: 24px; background: var(--color-border); margin-top: 4px;"
                      ></div>
                    {/if}
                  </div>
                  <div class="flex-1 pb-3">
                    <div class="flex items-center justify-between gap-2">
                      <p class="text-sm font-medium">{step.title}</p>
                      {#if step.status}
                        <span
                          class="wb2-pill text-[0.65rem]"
                          style="background: {getExecutionBadge(step.status)
                            .bg}; color: {getExecutionBadge(step.status).text};"
                          >{step.status}</span
                        >
                      {/if}
                    </div>
                    {#if step.result}
                      <pre
                        class="font-mono mt-1 max-h-32 overflow-auto text-xs"
                        style="color: var(--color-text-secondary);">{step.result}</pre>
                    {/if}
                    {#if step.details}
                      <details class="mt-1">
                        <summary
                          class="font-mono cursor-pointer text-xs"
                          style="color: var(--color-text-secondary);">details</summary
                        >
                        <pre
                          class="font-mono mt-1 max-h-24 overflow-auto text-[0.65rem]"
                          style="color: var(--color-text-secondary);">{safeJsonStringify(
                            step.details,
                          )}</pre>
                      </details>
                    {/if}
                  </div>
                </div>
              {/each}
            </div>
          {/if}
        {/if}
      </div>
    {/if}
  </div>

  <!-- Composer (pinned bottom) -->
  <div class="wb2-composer">
    <div class="wb2-composer-inner">
      {#if isClarificationMode}
        <form
          method="POST"
          action="?/resumeClarification"
          use:enhance={() => {
            isSubmittingClarification = true;
            formError = null;
            return async ({ update }) => {
              await update({ reset: false });
              isSubmittingClarification = false;
            };
          }}
        >
          <input type="hidden" name="dagId" value={currentDagId ?? ""} />
          <div class="wb2-input-wrapper">
            <textarea
              name="userResponse"
              rows="1"
              bind:value={clarificationResponse}
              placeholder="Type your clarification..."
              class="wb2-textarea"
            ></textarea>
            <button
              type="submit"
              class="wb2-send-btn"
              disabled={isSubmittingClarification ||
                !clarificationResponse.trim()}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="m5 12 7-7 7 7" /><path d="M12 19V5" />
              </svg>
            </button>
          </div>
        </form>
      {:else}
        <form
          method="POST"
          action="?/createExecute"
          use:enhance={({ formData, cancel }) => {
            const controller = new AbortController();
            submitAbort = controller;
            isSubmittingTask = true;
            formError = null;
            formData.delete("attachments");
            for (const file of selectedFiles)
              formData.append("attachments", file);
            const cronInput = localCronSchedule.trim();
            if (cronInput) {
              const converted = convertLocalCronToUtcForSubmission(
                cronInput,
                localUtcOffsetMinutes,
              );
              if (!converted.cronScheduleUtc || converted.error) {
                cancel();
                isSubmittingTask = false;
                showScheduleInput = true;
                submitAbort = null;
                formError =
                  converted.error ?? "Unable to convert cron schedule.";
                toastStore.addToast({ variant: "error", title: formError });
                return;
              }
              formData.set("cronSchedule", converted.cronScheduleUtc);
              formData.set("scheduleActive", "true");
            }
            return async ({ update }) => {
              submitAbort = null;
              await update({ reset: false });
              isSubmittingTask = false;
            };
          }}
        >
          <input type="hidden" name="agentName" value={selectedAgentName} />

          {#if formError}
            <div
              class="mb-2 rounded-lg px-3 py-2 text-xs"
              style="background: #fee2e2; color: #991b1b;"
            >
              {formError}
            </div>
          {/if}

          {#if selectedFiles.length > 0}
            <div class="mb-2 flex flex-wrap gap-1">
              {#each selectedFiles as file, index}
                <span class="wb2-file-tag">
                  {file.name}
                  <button
                    type="button"
                    onclick={() => removeFile(index)}
                    style="color: #a1a1aa; cursor: pointer; background: none; border: none; padding: 0; font-size: 0.7rem;"
                    >✕</button
                  >
                </span>
              {/each}
            </div>
          {/if}

          {#if showAdvanced}
            <div class="mb-2 flex gap-2">
              <input
                name="provider"
                bind:value={provider}
                placeholder="Provider"
                class="wb2-textarea"
                style="font-size: 0.8rem; padding: 6px 10px; border: 1px solid var(--color-border); border-radius: 10px; flex: 1;"
              />
              <input
                name="model"
                bind:value={model}
                placeholder="Model"
                class="wb2-textarea"
                style="font-size: 0.8rem; padding: 6px 10px; border: 1px solid var(--color-border); border-radius: 10px; flex: 1;"
              />
            </div>
          {/if}

          {#if showScheduleInput}
            <div class="mb-2 flex items-center gap-2">
              <input
                type="text"
                bind:value={localCronSchedule}
                placeholder="30 9 * * 1-5"
                class="wb2-textarea font-mono"
                style="font-size: 0.8rem; padding: 6px 10px; border: 1px solid var(--color-border); border-radius: 10px; max-width: 200px;"
              />
              <span class="text-xs" style="color: var(--color-text-secondary);"
                >in {localTimeZone}</span
              >
            </div>
          {/if}

          {#if isSubmittingTask}
            <div class="wb2-submitting-bar">
              <div
                class="wb2-spinner"
                style="border-color: rgba(99,102,241,0.3); border-top-color: #6366f1;"
              ></div>
              <span>Submitting task…</span>
            </div>
          {/if}

          <div class="wb2-input-wrapper">
            <textarea
              name="goalText"
              rows="8"
              bind:value={goalText}
              placeholder="Describe your task..."
              class="wb2-textarea"
              disabled={isSubmittingTask}
            ></textarea>

            <div class="flex items-center gap-0.5">
              {#if agentNames.length > 1}
                <select
                  bind:value={selectedAgentName}
                  class="font-mono"
                  style="background: transparent; border: none; color: #a1a1aa; font-size: 0.7rem; outline: none; cursor: pointer; max-width: 100px;"
                >
                  {#each agentNames as agentName}
                    <option value={agentName}>{agentName}</option>
                  {/each}
                </select>
              {/if}
              <Tooltip text="Attach files" position="top">
                <button
                  type="button"
                  class="wb2-icon-btn"
                  onclick={openFilePicker}
                  aria-label="Attach"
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
                    <path
                      d="M12.586 12.586a2 2 0 1 0 2.828 2.828l5.657-5.657a4 4 0 1 0-5.657-5.657l-6.364 6.364a6 6 0 1 0 8.485 8.485L22 14"
                    />
                  </svg>
                </button>
              </Tooltip>
              <Tooltip text="Cron schedule" position="top">
                <button
                  type="button"
                  class="wb2-icon-btn"
                  onclick={() => {
                    showScheduleInput = !showScheduleInput;
                  }}
                  aria-label="Cron"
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
                    <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
                  </svg>
                </button>
              </Tooltip>
              <Tooltip text="Options" position="top">
                <button
                  type="button"
                  class="wb2-icon-btn"
                  onclick={() => {
                    showAdvanced = !showAdvanced;
                  }}
                  aria-label="Options"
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
                    <circle cx="12" cy="12" r="1" /><circle
                      cx="19"
                      cy="12"
                      r="1"
                    /><circle cx="5" cy="12" r="1" />
                  </svg>
                </button>
              </Tooltip>
              {#if isSubmittingTask}
                <Tooltip text="Stop" position="top">
                  <button
                    type="button"
                    class="wb2-send-btn"
                    style="background: #dc2626;"
                    onclick={() => {
                      if (submitAbort) {
                        submitAbort.abort();
                        submitAbort = null;
                      }
                      isSubmittingTask = false;
                    }}
                  >
                    <div class="wb2-spinner"></div>
                  </button>
                </Tooltip>
              {:else}
                <button
                  type="submit"
                  class="wb2-send-btn"
                  disabled={!goalText.trim()}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="m5 12 7-7 7 7" /><path d="M12 19V5" />
                  </svg>
                </button>
              {/if}
            </div>
          </div>

          <input
            bind:this={fileInput}
            type="file"
            accept="text/*,image/*,.pdf,application/pdf"
            multiple
            class="hidden"
            onchange={handleFileSelection}
          />
        </form>
      {/if}
    </div>
  </div>

  <!-- Hidden forms -->
  <form
    method="POST"
    action="?/viewArtifacts"
    bind:this={artifactForm}
    use:enhance={() => {
      isLoadingArtifacts = true;
      return async ({ update }) => {
        await update({ reset: false });
      };
    }}
    class="hidden"
  >
    <input type="hidden" name="executionId" value={latestExecution?.id ?? ""} />
  </form>
  <form
    method="POST"
    action="?/viewTrace"
    bind:this={traceForm}
    use:enhance={() => {
      isLoadingTrace = true;
      return async ({ update }) => {
        await update({ reset: false });
      };
    }}
    class="hidden"
  >
    <input type="hidden" name="executionId" value={latestExecution?.id ?? ""} />
  </form>
</div>

<style>
  .wb2-root {
    min-height: 100vh;
    background: var(--color-bg);
    color: var(--color-text);
    display: flex;
    flex-direction: column;
  }

  .wb2-topbar {
    padding: 14px 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    border-bottom: 1px solid var(--color-border);
  }

  .wb2-timeline {
    flex: 1;
    overflow-y: auto;
    padding: 24px 24px 180px;
    max-width: 800px;
    margin: 0 auto;
    width: 100%;
  }

  .wb2-card {
    background: var(--color-bg-secondary);
    border: 1px solid var(--color-border);
    border-radius: 16px;
    padding: 20px 24px;
    margin-bottom: 16px;
    transition: box-shadow 0.2s;
    animation: wb2-slide-in 0.35s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .wb2-card:hover {
    box-shadow: var(--shadow-md);
  }

  @keyframes wb2-slide-in {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .wb2-event-bubble {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--color-bg-secondary);
    border-radius: 10px;
    padding: 6px 12px;
    margin: 3px 4px;
    font-size: 0.75rem;
    transition: background 0.15s;
  }
  .wb2-event-bubble:hover {
    background: var(--color-border);
  }

  .wb2-composer {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    z-index: 50;
    background: color-mix(in srgb, var(--color-bg) 92%, transparent);
    backdrop-filter: blur(16px) saturate(180%);
    border-top: 1px solid var(--color-border);
    padding: 16px 24px 20px;
  }

  .wb2-composer-inner {
    max-width: 800px;
    margin: 0 auto;
  }

  .wb2-input-wrapper {
    display: flex;
    align-items: flex-end;
    gap: 10px;
    background: var(--color-bg-secondary);
    border: 1.5px solid var(--color-border);
    border-radius: 16px;
    padding: 8px 12px;
    transition:
      border-color 0.2s,
      box-shadow 0.2s;
  }
  .wb2-input-wrapper:focus-within {
    border-color: var(--color-primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 12%, transparent);
  }

  .wb2-textarea {
    flex: 1;
    border: none;
    outline: none;
    background: transparent;
    color: var(--color-text);
    font-size: 0.875rem;
    line-height: 1.5;
    resize: none;
    padding: 4px 0;
    min-height: 24px;
    max-height: 240px;
  }
  .wb2-textarea::placeholder {
    color: var(--color-text-secondary);
  }

  .wb2-send-btn {
    width: 36px;
    height: 36px;
    border-radius: 12px;
    background: var(--color-primary);
    color: #fff;
    border: none;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    flex-shrink: 0;
    transition: all 0.2s;
  }
  .wb2-send-btn:hover {
    transform: scale(1.05);
  }
  .wb2-send-btn:disabled {
    opacity: 0.3;
    cursor: not-allowed;
    transform: none;
  }

  .wb2-icon-btn {
    width: 32px;
    height: 32px;
    border-radius: 10px;
    border: none;
    background: transparent;
    color: var(--color-text-secondary);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.15s;
    flex-shrink: 0;
  }
  .wb2-icon-btn:hover {
    background: var(--color-bg-secondary);
    color: var(--color-text);
  }

  .wb2-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px 10px;
    border-radius: 100px;
    font-size: 0.7rem;
    font-weight: 600;
    letter-spacing: 0.03em;
  }

  .wb2-tab {
    padding: 7px 16px;
    border-radius: 10px;
    font-size: 0.85rem;
    font-weight: 500;
    cursor: pointer;
    border: none;
    background: transparent;
    color: var(--color-text-secondary);
    transition: all 0.15s;
  }
  .wb2-tab:hover {
    color: var(--color-text);
    background: var(--color-bg-secondary);
  }
  .wb2-tab.active {
    color: var(--color-text);
    background: var(--color-bg-secondary);
    font-weight: 600;
  }

  .wb2-prose :global(h1),
  .wb2-prose :global(h2),
  .wb2-prose :global(h3) {
    font-weight: 700;
    margin-top: 0.8em;
    margin-bottom: 0.4em;
  }
  .wb2-prose :global(h2) {
    font-size: 1.25rem;
  }
  .wb2-prose :global(p) {
    margin: 0.5em 0;
    line-height: 1.7;
  }
  .wb2-prose :global(pre) {
    background: var(--color-bg-secondary);
    border-radius: 12px;
    padding: 14px;
    overflow-x: auto;
    font-size: 0.875rem;
  }
  .wb2-prose :global(code) {
    font-size: 0.875em;
  }
  .wb2-prose :global(ul),
  .wb2-prose :global(ol) {
    padding-left: 1.5em;
  }
  .wb2-prose :global(li) {
    margin: 0.25em 0;
  }
  .wb2-prose :global(a) {
    color: var(--color-primary);
    text-decoration: underline;
  }

  .wb2-clarification-card {
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-radius: 16px;
    padding: 20px 24px;
  }
  :global(.dark) .wb2-clarification-card {
    background: #422006;
    border-color: #854d0e;
  }

  .wb2-file-tag {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: var(--color-bg-secondary);
    border-radius: 8px;
    padding: 4px 10px;
    font-size: 0.75rem;
    color: var(--color-text-secondary);
  }

  .wb2-empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 80px 20px;
    text-align: center;
  }

  @keyframes wb2-spin {
    to {
      transform: rotate(360deg);
    }
  }
  .wb2-spinner {
    width: 16px;
    height: 16px;
    border: 2px solid color-mix(in srgb, var(--color-text) 30%, transparent);
    border-top-color: var(--color-text);
    border-radius: 50%;
    animation: wb2-spin 0.6s linear infinite;
  }

  .wb2-submitting-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    font-size: 0.8rem;
    color: var(--color-text-secondary);
    animation: wb2-pulse 1.5s ease-in-out infinite;
  }
  @keyframes wb2-pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.5;
    }
  }
</style>
