<script lang="ts">
  import { page } from "$app/state";
  import { navigating } from "$app/stores";
  import { enhance } from "$app/forms";
  import { invalidateAll, goto } from "$app/navigation";
  import { Skeleton, Tabs, MermaidDiagram } from "$lib/components";
  import { toastStore } from "$lib/stores/toast";
  import {
    createPlanMetadata,
    getStatusColor,
    renderMarkdown,
    type Plan,
  } from "$lib/utils/plan-metadata.svelte";
  import RealtimeEventsPanel from "./RealtimeEventsPanel.svelte";
  import PlanDeleteModal from "./PlanDeleteModal.svelte";

  let { data, form } = $props();

  let plan = $derived(data.plan as Plan | null);
  let dagDetails = $derived(data.dagDetails as Record<string, unknown> | null);
  let error = $derived(data.error as string | null);
  let isNavigating = $derived(!!$navigating);

  const user = $derived(page.data.user as { role: string } | null);
  const isAdmin = $derived(user != null && user.role === "admin");

  interface ExecutionStepView {
    title: string;
    status: string | null;
    result: string | null;
    details: Record<string, unknown> | null;
    raw: string | null;
    isRaw: boolean;
  }

  interface ExecutionView {
    id: string;
    mode: "details" | "steps" | "artifacts" | "stats";
    html: string;
    steps?: ExecutionStepView[];
    stepsPayload?: Record<string, unknown> | null;
    artifacts?: ExecutionArtifactView[];
    statsPayload?: Record<string, unknown> | null;
  }

  interface ExecutionArtifactView {
    path: string;
    html: string;
    error?: string | null;
  }

  interface ArtifactTab {
    id: string;
    label: string;
    html: string;
  }

  interface ExecutionStatsView {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
    costUsd?: number;
    executionId?: string;
    raw: Record<string, unknown> | null;
  }

  let isExecuting = $state(false);
  let showDeleteConfirm = $state(false);
  let dagDetailsOpen = $state(false);
  let currentExecutionId = $state<string | null>(null);
  let executionView = $state<ExecutionView | null>(null);
  let executionViewKey = $state<string | null>(null);
  let openStepIndex = $state<number | null>(null);
  let artifactTabs = $state<ArtifactTab[]>([]);
  let activeArtifactTabId = $state<string | null>(null);
  let lastHandledActionKey = $state<string | null>(null);
  let lastHandledStatusKey = $state<string | null>(null);
  let executionLoading = $state<{
    id: string;
    mode: "details" | "steps" | "artifacts" | "stats" | "delete";
  } | null>(null);
  let executionError = $state<string | null>(null);
  let executionStats = $state<ExecutionStatsView | null>(null);
  let artifactTabRefs = $state<Record<string, HTMLButtonElement>>({});

  const hasExecutions = $derived((plan?.executions?.length ?? 0) > 0);

  const meta = $derived.by(() => createPlanMetadata(dagDetails));

  const safeJsonStringify = (value: unknown) => {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      return '"[unserializable value]"';
    }
  };

  const formatValueMarkdown = (value: unknown) => {
    if (typeof value === "string") return value;
    return `\n\`\`\`json\n${safeJsonStringify(value)}\n\`\`\`\n`;
  };

  const escapeHtml = (value: string) =>
    value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");

  const formatExecutionDetails = (payload: Record<string, unknown>) => {
    const result =
      payload.result ??
      payload.finalResult ??
      payload.final_result ??
      payload.output ??
      payload.response;
    const synthesisResult =
      payload.synthesisResult ??
      payload.synthesis_result ??
      payload.synthesis ??
      payload.synthesisPlan;
    const synthesisContent =
      synthesisResult != null
        ? typeof synthesisResult === "string"
          ? synthesisResult
          : safeJsonStringify(synthesisResult)
        : null;
    const resultSection =
      result != null
        ? `### Final Result\n${formatValueMarkdown(result)}`
        : "### Final Result\nNo final result returned.";
    return {
      markdown: [
        "## Execution Details",
        resultSection,
        "### Raw Details",
        formatValueMarkdown(payload),
      ].join("\n\n"),
      synthesisHtml: synthesisContent
        ? `<details><summary>Synthesis Result</summary>${renderMarkdown(synthesisContent)}</details>`
        : null,
    };
  };

  const formatExecutionStepDetails = (details: Record<string, unknown>) => {
    return Object.entries(details).map(([key, value]) => {
      if (value == null) {
        return { key, value: null, isJson: false };
      }
      if (typeof value === "string") {
        return { key, value, isJson: false };
      }
      return { key, value: safeJsonStringify(value), isJson: true };
    });
  };

  const formatExecutionSteps = (payload: Record<string, unknown>) => {
    const rawSteps =
      (payload.sub_steps as unknown[]) ??
      (payload.subSteps as unknown[]) ??
      (payload.steps as unknown[]);
    if (!Array.isArray(rawSteps) || rawSteps.length === 0) {
      return {
        markdown: [
          "## Execution Sub-steps",
          "No sub-steps found.",
          "### Raw Response",
          formatValueMarkdown(payload),
        ].join("\n\n"),
        steps: [],
      };
    }

    const steps = rawSteps.map((step, index) => {
      if (!step || typeof step !== "object") {
        return {
          title: `Step ${index + 1}`,
          status: null,
          result: null,
          details: null,
          raw: typeof step === "string" ? step : safeJsonStringify(step),
          isRaw: true,
        } satisfies ExecutionStepView;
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
      } satisfies ExecutionStepView;
    });

    const sections = steps.map((step) => {
      const blocks = [`### ${step.title}`];
      if (step.status) {
        blocks.push(`Status: ${step.status}`);
      }
      if (step.isRaw && step.raw) {
        blocks.push(formatValueMarkdown(step.raw));
        return blocks.join("\n\n");
      }
      if (step.result != null) {
        blocks.push(
          `<details><summary>Result</summary><pre><code>${escapeHtml(step.result)}</code></pre></details>`,
        );
      }
      if (step.details) {
        blocks.push("#### Details");
        blocks.push(formatValueMarkdown(step.details));
      }
      return blocks.join("\n\n");
    });

    return {
      markdown: ["## Execution Sub-steps", ...sections].join("\n\n"),
      steps,
    };
  };

  const extractArtifactPathsFromSteps = (
    payload: Record<string, unknown> | null | undefined,
  ) => {
    if (!payload) return [] as string[];
    const rawSteps =
      (payload.sub_steps as unknown[]) ??
      (payload.subSteps as unknown[]) ??
      (payload.steps as unknown[]);
    if (!Array.isArray(rawSteps)) return [] as string[];
    const paths = rawSteps.flatMap((step) => {
      if (!step || typeof step !== "object") return [] as string[];
      const record = step as Record<string, unknown>;
      const directPath =
        (record.artifactPath as string) ??
        (record.artifact_path as string) ??
        (record.path as string) ??
        null;
      const directPaths =
        (record.artifactPaths as string[]) ??
        (record.artifact_paths as string[]) ??
        null;
      const artifacts = record.artifacts as
        | { path?: string | null }[]
        | null
        | undefined;
      const toolName =
        (record.toolOrPromptName as string) ??
        (record.tool_name as string) ??
        null;
      const toolParams = record.toolOrPromptParams as
        | { path?: string | null }
        | null
        | undefined;
      const toolPath =
        toolName === "writeFile" || toolName === "readFile"
          ? (toolParams?.path ?? null)
          : null;
      const fromArtifacts = Array.isArray(artifacts)
        ? artifacts
            .map((artifact) => artifact?.path)
            .filter((path): path is string => typeof path === "string")
        : [];
      const fromDirectPaths = Array.isArray(directPaths)
        ? directPaths.filter((path): path is string => typeof path === "string")
        : [];
      return [directPath, toolPath, ...fromDirectPaths, ...fromArtifacts].filter(
        (path): path is string => typeof path === "string" && path.length > 0,
      );
    });
    return Array.from(new Set(paths));
  };

  const normalizeArtifactTabId = (
    path: string | null | undefined,
    index: number,
  ) => {
    const sanitized = (typeof path === 'string' ? path : '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    return sanitized ? `artifact-${sanitized}` : `artifact-${index + 1}`;
  };

  const formatArtifactContent = (value: unknown) => {
    if (value == null) return "";
    if (typeof value === "string") return value;
    return `\n\`\`\`json\n${safeJsonStringify(value)}\n\`\`\`\n`;
  };

  const buildArtifactTabs = (artifacts: ExecutionArtifactView[]) => {
    return artifacts.map((artifact, index) => {
      const label =
        typeof artifact.path === 'string' && artifact.path.trim().length > 0
          ? artifact.path
          : `Artifact ${index + 1}`;
      const html = artifact.error
        ? renderMarkdown(`### Error\n${formatValueMarkdown(artifact.error)}`)
        : artifact.html;

      return {
        id: normalizeArtifactTabId(label, index),
        label,
        html,
      };
    });
  };

  const parseNumber = (value: unknown) => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string") {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : null;
    }
    return null;
  };

  const formatStatsDisplay = (payload: Record<string, unknown> | null) => {
    if (!payload) return null;
    const usage = payload.usage as Record<string, unknown> | null | undefined;
    const promptTokens =
      parseNumber(usage?.promptTokens) ??
      parseNumber(usage?.prompt_tokens) ??
      parseNumber(payload.promptTokens) ??
      parseNumber(payload.prompt_tokens);
    const completionTokens =
      parseNumber(usage?.completionTokens) ??
      parseNumber(usage?.completion_tokens) ??
      parseNumber(payload.completionTokens) ??
      parseNumber(payload.completion_tokens);
    const totalTokens =
      parseNumber(usage?.totalTokens) ??
      parseNumber(usage?.total_tokens) ??
      parseNumber(payload.totalTokens) ??
      parseNumber(payload.total_tokens);
    const costUsd =
      parseNumber(payload.costUsd) ??
      parseNumber(payload.cost_usd) ??
      parseNumber(payload.total_cost) ??
      parseNumber(payload.totalCost) ??
      parseNumber(payload.cost);
    const executionId =
      (payload.executionId as string) ??
      (payload.id as string) ??
      undefined;
    return {
      promptTokens: promptTokens ?? undefined,
      completionTokens: completionTokens ?? undefined,
      totalTokens: totalTokens ?? undefined,
      costUsd: costUsd ?? undefined,
      executionId,
      raw: payload,
    } satisfies ExecutionStatsView;
  };

  const enhanceExecutionAction = (
    id: string,
    mode: "details" | "steps" | "artifacts" | "stats" | "delete",
  ) => {
    return () => {
      lastHandledActionKey = null;
      executionLoading = { id, mode };
      executionError = null;
      return async ({ update }: { update: () => Promise<void> }) => {
        await update();
      };
    };
  };

  $effect(() => {
    const nextKey = executionView
      ? `${executionView.id}:${executionView.mode}`
      : null;
    if (executionViewKey !== nextKey) {
      executionViewKey = nextKey;
      openStepIndex = null;
      if (!executionView) {
        artifactTabs = [];
        activeArtifactTabId = null;
        executionStats = null;
      }
    }
  });

  $effect(() => {
    if (executionView?.mode === "artifacts") {
      artifactTabs = buildArtifactTabs(executionView.artifacts ?? []);
      const hasActive = artifactTabs.some((tab) => tab.id === activeArtifactTabId);
      if (!hasActive) {
        activeArtifactTabId = artifactTabs[0]?.id ?? null;
      }
    } else {
      artifactTabs = [];
      activeArtifactTabId = null;
    }
  });

  $effect(() => {
    if (executionView?.mode === "stats") {
      executionStats = formatStatsDisplay(executionView.statsPayload ?? null);
    } else {
      executionStats = null;
    }
  });

  const handleArtifactTabKeydown = (event: KeyboardEvent) => {
    if (!artifactTabs.length) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const currentIndex = artifactTabs.findIndex(
      (tab) => tab.id === activeArtifactTabId,
    );
    const startIndex = currentIndex >= 0 ? currentIndex : 0;
    const offset = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex =
      (startIndex + offset + artifactTabs.length) % artifactTabs.length;
    activeArtifactTabId = artifactTabs[nextIndex].id;
    artifactTabRefs[artifactTabs[nextIndex].id]?.focus();
  };

  $effect(() => {
    if (!form) return;
    const shouldHandleStatus = (() => {
      if (!("status" in form)) return false;
      const statusKey =
        form.status === "executed"
          ? `executed:${(form as { executionId?: string }).executionId ?? ""}`
          : form.status === "deleted"
            ? "deleted"
            : `status:${String(form.status ?? "")}`;
      if (statusKey === lastHandledStatusKey) return false;
      lastHandledStatusKey = statusKey;
      return true;
    })();

    if (shouldHandleStatus) {
      if (form.status === "executed") {
        console.debug("[plan] execution status form", form);
        const execId = (form as { executionId?: string }).executionId;
        toastStore.addToast({
          variant: "success",
          title: `Plan executed${execId ? ` (ID: ${execId})` : ""}`,
        });
        if (execId) {
          currentExecutionId = execId;
        }
        invalidateAll();
      } else if (form.status === "deleted") {
        toastStore.addToast({
          variant: "success",
          title: "Plan deleted successfully",
        });
        goto("/");
      }
    }

    if (form && "executionAction" in form) {
      const actionForm = form as {
        executionAction?: "details" | "steps" | "artifacts" | "stats" | "delete";
        executionId?: string;
        payload?: Record<string, unknown>;
        artifacts?: {
          path: string;
          content?: unknown;
          error?: string;
        }[];
        stepsPayload?: Record<string, unknown> | null;
        error?: string;
      };
      const actionKey = actionForm.executionAction
        ? `${actionForm.executionAction}:${actionForm.executionId ?? ""}`
        : null;
      if (actionKey && actionKey === lastHandledActionKey) return;
      lastHandledActionKey = actionKey;
      console.debug("[plan] execution form", form);
      executionLoading = null;
      if (actionForm.executionAction === "delete") {
        toastStore.addToast({
          variant: "success",
          title: "Execution deleted",
        });
        if (executionView?.id === actionForm.executionId) {
          executionView = null;
        }
        invalidateAll();
      } else if (
        actionForm.executionAction === "details" ||
        actionForm.executionAction === "steps" ||
        actionForm.executionAction === "artifacts" ||
        actionForm.executionAction === "stats"
      ) {
        const payload = actionForm.payload;
        if (actionForm.executionId) {
          if (actionForm.executionAction === "artifacts") {
            console.debug("[plan] artifacts form", form);
            const stepsPayload = actionForm.stepsPayload ?? payload ?? null;
            const artifactPaths = extractArtifactPathsFromSteps(stepsPayload);
            console.debug("[plan] artifact paths from steps payload", {
              executionId: actionForm.executionId,
              artifactPaths,
              stepsPayload,
            });
          }
          const detailsResult =
            actionForm.executionAction === "details" && payload
              ? formatExecutionDetails(payload)
              : null;
          const stepsResult =
            actionForm.executionAction === "steps" && payload
              ? formatExecutionSteps(payload)
              : null;
          const artifacts =
            actionForm.executionAction === "artifacts"
              ? (actionForm.artifacts ?? [])
              : [];
          const artifactView = artifacts.map((artifact, index) => {
            const path =
              typeof artifact.path === 'string' && artifact.path.trim().length > 0
                ? artifact.path
                : `artifact-${index + 1}`;
            const markdown = artifact.error
              ? `## Artifact ${path}\n\n${formatValueMarkdown(
                  artifact.error,
                )}`
              : formatArtifactContent(artifact.content ?? "");
            return {
              path,
              html: renderMarkdown(markdown),
              error: artifact.error ?? null,
            } satisfies ExecutionArtifactView;
          });
          console.debug("[plan] execution artifacts payload", {
            executionId: actionForm.executionId,
            artifacts,
            artifactView,
          });
          const markdown = detailsResult
            ? detailsResult.markdown
            : (stepsResult?.markdown ?? "");
          const synthesisHtml = detailsResult?.synthesisHtml ?? null;
          const html = markdown
            ? `${renderMarkdown(markdown)}${synthesisHtml ?? ""}`
            : "";
          executionView = {
            id: actionForm.executionId,
            mode: actionForm.executionAction,
            html,
            steps: stepsResult?.steps,
            stepsPayload: stepsResult
              ? payload
              : actionForm.executionAction === "artifacts"
                ? actionForm.stepsPayload
                : null,
            artifacts: artifactView,
            statsPayload:
              actionForm.executionAction === "stats" && payload ? payload : null,
          };
          if (actionForm.executionAction === "artifacts") {
            console.debug("[plan] artifact tabs built", {
              executionId: actionForm.executionId,
              artifactTabs: buildArtifactTabs(artifactView),
            });
          }
          if (actionForm.executionAction === "stats") {
            console.debug("[plan] execution stats", {
              executionId: actionForm.executionId,
              payload,
              executionStats: formatStatsDisplay(payload ?? null),
            });
          }
          executionError = null;
        }
      }
    }
    if (form && "error" in form) {
      const errorMessage =
        (form as { error?: string }).error ?? "An error occurred";
      if (form && "executionAction" in form) {
        executionError = errorMessage;
      }
      toastStore.addToast({
        variant: "error",
        title: errorMessage,
      });
    }
  });
</script>

<section class="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
  <!-- Back Button -->
  <a
    href="/"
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
      <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
        <h1
          class="text-xl font-bold sm:text-2xl"
          style="color: var(--color-text);"
        >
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
      <div class="flex flex-wrap gap-2">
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
          <input type="hidden" name="provider" value="openrouter" />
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
      class="mb-6 rounded-lg border p-4 sm:p-5"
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
    {#if meta.metadata}
      <div
        class="mb-6 rounded-lg border p-4 sm:p-5"
        style="border-color: var(--color-border); background-color: var(--color-bg);"
      >
        <Tabs
          tabs={[
            { id: "goal", label: "Goal", content: goalTab },
            { id: "entities", label: "Entities", content: entitiesTab },
            { id: "tasks", label: "Tasks", content: tasksTab },
            { id: "graph", label: "Graph", content: graphTab },
            { id: "other", label: "Other", content: otherTab },
            { id: "stats", label: "Stats", content: statsTab },
          ]}
        />
      </div>
    {/if}

    <!-- Realtime Progress -->
    <RealtimeEventsPanel executionId={currentExecutionId} />

    <!-- DAG Details (raw) -->
    {#if isAdmin && dagDetails}
      <div
        class="mb-6 rounded-lg border"
        style="border-color: var(--color-border); background-color: var(--color-bg);"
      >
        <button
          onclick={() => {
            dagDetailsOpen = !dagDetailsOpen;
          }}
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
            style="color: var(--color-text-secondary); transform: rotate({dagDetailsOpen
              ? '180deg'
              : '0deg'});"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
        {#if dagDetailsOpen}
          <div class="px-5 pb-5">
            <pre
              class="overflow-x-auto rounded-md p-4 text-xs leading-relaxed"
              style="background-color: var(--color-surface, rgba(0,0,0,0.05)); color: var(--color-text);">{safeJsonStringify(
                dagDetails,
              )}</pre>
          </div>
        {/if}
      </div>
    {/if}

    <!-- Execution History -->
    <div
      class="rounded-lg border p-4 sm:p-5"
      style="border-color: var(--color-border); background-color: var(--color-bg);"
    >
      <h2
        class="mb-3 text-sm font-semibold uppercase tracking-wide"
        style="color: var(--color-text-secondary);"
      >
        Execution History
      </h2>

      {#if executionView}
        <div
          class="mb-4 rounded-lg border p-4"
          style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
        >
          <div
            class="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
          >
            <div>
              <p
                class="text-xs font-semibold uppercase tracking-wide"
                style="color: var(--color-text-secondary);"
              >
                Execution {executionView.mode === "details"
                  ? "Details"
                  : executionView.mode === "steps"
                    ? "Sub-steps"
                    : executionView.mode === "artifacts"
                      ? "Artifacts"
                      : "Stats"}
              </p>
              <p class="font-mono text-sm" style="color: var(--color-text);">
                {executionView.id}
              </p>
            </div>
            <button
              type="button"
              onclick={() => {
                executionView = null;
                executionError = null;
              }}
              class="rounded px-2 py-1 text-xs font-medium transition-colors"
              style="color: var(--color-text-secondary);"
            >
              Clear
            </button>
          </div>
          {#if executionError}
            <p class="text-xs" style="color: #dc2626;">{executionError}</p>
          {/if}
          {#if executionView.mode === "artifacts"}
            {#if executionView.artifacts && executionView.artifacts.length > 0}
              <div>
                <div
                  class="no-scrollbar overflow-x-auto border-b"
                  style="border-color: var(--color-border);"
                >
                  <div
                    role="tablist"
                    class="inline-flex min-w-max"
                    tabindex="0"
                    onkeydown={handleArtifactTabKeydown}
                  >
                    {#each artifactTabs as tab}
                      <button
                        bind:this={artifactTabRefs[tab.id]}
                        role="tab"
                        id="artifact-tab-{tab.id}"
                        aria-selected={activeArtifactTabId === tab.id}
                        aria-controls="artifact-panel-{tab.id}"
                        tabindex={activeArtifactTabId === tab.id ? 0 : -1}
                        class="px-4 py-3 text-sm font-medium transition-colors"
                        style="color: {activeArtifactTabId === tab.id
                          ? 'var(--color-primary)'
                          : 'var(--color-text-secondary)'};"
                        onclick={() => {
                          activeArtifactTabId = tab.id;
                        }}
                      >
                        {tab.label}
                      </button>
                    {/each}
                  </div>
                </div>
                {#each artifactTabs as tab}
                  {#if activeArtifactTabId === tab.id}
                    <div
                      role="tabpanel"
                      id="artifact-panel-{tab.id}"
                      aria-labelledby="artifact-tab-{tab.id}"
                      class="pt-4"
                    >
                      <div
                        class="prose dark:prose-invert max-w-none text-sm"
                        style="color: var(--color-text);"
                      >
                        {@html tab.html}
                      </div>
                    </div>
                  {/if}
                {/each}
              </div>
            {:else}
              <p class="text-xs italic" style="color: var(--color-text-secondary);">
                No artifacts found for this execution.
              </p>
            {/if}
          {:else if executionView.mode === "stats"}
            {#if executionStats}
              <div class="space-y-3">
                <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {#if executionStats.promptTokens != null}
                    <div
                      class="rounded-lg border p-3 text-center"
                      style="border-color: var(--color-border); background-color: var(--color-bg);"
                    >
                      <p
                        class="text-lg font-bold tabular-nums"
                        style="color: var(--color-text);"
                      >
                        {executionStats.promptTokens.toLocaleString()}
                      </p>
                      <p
                        class="text-xs"
                        style="color: var(--color-text-secondary);"
                      >
                        Prompt Tokens
                      </p>
                    </div>
                  {/if}
                  {#if executionStats.completionTokens != null}
                    <div
                      class="rounded-lg border p-3 text-center"
                      style="border-color: var(--color-border); background-color: var(--color-bg);"
                    >
                      <p
                        class="text-lg font-bold tabular-nums"
                        style="color: var(--color-text);"
                      >
                        {executionStats.completionTokens.toLocaleString()}
                      </p>
                      <p
                        class="text-xs"
                        style="color: var(--color-text-secondary);"
                      >
                        Completion Tokens
                      </p>
                    </div>
                  {/if}
                  {#if executionStats.totalTokens != null}
                    <div
                      class="rounded-lg border p-3 text-center"
                      style="border-color: var(--color-border); background-color: var(--color-bg);"
                    >
                      <p
                        class="text-lg font-bold tabular-nums"
                        style="color: var(--color-text);"
                      >
                        {executionStats.totalTokens.toLocaleString()}
                      </p>
                      <p
                        class="text-xs"
                        style="color: var(--color-text-secondary);"
                      >
                        Total Tokens
                      </p>
                    </div>
                  {/if}
                  {#if executionStats.costUsd != null}
                    <div
                      class="rounded-lg border p-3 text-center"
                      style="border-color: var(--color-border); background-color: var(--color-bg);"
                    >
                      <p
                        class="text-lg font-bold tabular-nums"
                        style="color: var(--color-primary);"
                      >
                        ${executionStats.costUsd.toFixed(4)}
                      </p>
                      <p
                        class="text-xs"
                        style="color: var(--color-text-secondary);"
                      >
                        Cost (USD)
                      </p>
                    </div>
                  {/if}
                </div>
                {#if executionStats.executionId}
                  <div
                    class="rounded-lg border p-3 text-xs"
                    style="border-color: var(--color-border); background-color: var(--color-bg);"
                  >
                    <p class="font-mono" style="color: var(--color-text);">
                      Execution ID: {executionStats.executionId}
                    </p>
                  </div>
                {/if}
                <details>
                  <summary
                    class="cursor-pointer text-xs font-semibold"
                    style="color: var(--color-text-secondary);"
                  >
                    Raw stats
                  </summary>
                  <pre
                    class="mt-2 overflow-x-auto rounded-md p-2 text-xs"
                    style="background-color: var(--color-bg-secondary); color: var(--color-text);">{safeJsonStringify(
                      executionStats.raw,
                    )}</pre>
                </details>
              </div>
            {:else}
              <p class="text-xs italic" style="color: var(--color-text-secondary);">
                No stats available for this execution.
              </p>
            {/if}
          {:else if executionView.mode === "steps" && executionView.steps && executionView.steps.length > 0}
            <div class="space-y-3">
              {#each executionView.steps as step, index}
                <details
                  class="rounded-lg border p-3"
                  style="border-color: var(--color-border); background-color: var(--color-bg);"
                  open={openStepIndex === index}
                >
                  <summary
                    class="flex cursor-pointer items-center justify-between gap-2"
                    onclick={(event) => {
                      event.preventDefault();
                      openStepIndex = openStepIndex === index ? null : index;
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
                          background-color: {getStatusColor(step.status).bg};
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
            {#if executionView.stepsPayload}
              <details class="mt-3">
                <summary
                  class="cursor-pointer text-xs font-semibold"
                  style="color: var(--color-text-secondary);"
                >
                  Raw steps payload
                </summary>
                <pre
                  class="mt-2 overflow-x-auto rounded-md p-2 text-xs"
                  style="background-color: var(--color-bg-secondary); color: var(--color-text);">{safeJsonStringify(
                    executionView.stepsPayload,
                  )}</pre>
              </details>
            {/if}
          {:else if executionView.mode === "details"}
            <div
              class="prose dark:prose-invert max-w-none text-sm"
              style="color: var(--color-text);"
            >
              {@html executionView.html}
            </div>
          {:else}
            <p class="text-xs italic" style="color: var(--color-text-secondary);">
              No execution data available.
            </p>
          {/if}
        </div>
      {/if}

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
              class="flex flex-col gap-2 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              style="border-color: var(--color-border);"
            >
              <div
                class="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <span
                  class="font-mono text-sm"
                  style="color: var(--color-text);"
                >
                  {execution.id}
                </span>
                <span
                  class="self-start rounded-full px-3 py-1 text-xs font-medium capitalize sm:self-auto"
                  style="
                    background-color: {getStatusColor(execution.status).bg};
                    color: {getStatusColor(execution.status).text};
                  "
                >
                  {execution.status ?? "unknown"}
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <form
                  method="POST"
                  action="?/executionDetails"
                  use:enhance={enhanceExecutionAction(execution.id, "details")}
                >
                  <input
                    type="hidden"
                    name="executionId"
                    value={execution.id}
                  />
                  <button
                    type="submit"
                    class="rounded border p-2 text-xs font-medium transition-colors disabled:opacity-50"
                    style="border-color: var(--color-border); color: var(--color-text-secondary);"
                    title="View execution details"
                    disabled={executionLoading?.id === execution.id &&
                      executionLoading?.mode === "details"}
                  >
                    {#if executionLoading?.id === execution.id && executionLoading?.mode === "details"}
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
                <form
                  method="POST"
                  action="?/executionSteps"
                  use:enhance={enhanceExecutionAction(execution.id, "steps")}
                >
                  <input
                    type="hidden"
                    name="executionId"
                    value={execution.id}
                  />
                  <button
                    type="submit"
                    class="rounded border p-2 text-xs font-medium transition-colors disabled:opacity-50"
                    style="border-color: var(--color-border); color: var(--color-text-secondary);"
                    title="View execution sub-steps"
                    disabled={executionLoading?.id === execution.id &&
                      executionLoading?.mode === "steps"}
                  >
                    {#if executionLoading?.id === execution.id && executionLoading?.mode === "steps"}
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
                        <path d="M3 12h5" />
                        <path d="M3 6h5" />
                        <path d="M3 18h5" />
                        <path d="M10 6h11" />
                        <path d="M10 12h11" />
                        <path d="M10 18h11" />
                      </svg>
                    {/if}
                  </button>
                </form>
                <form
                  method="POST"
                  action="?/executionArtifacts"
                  use:enhance={enhanceExecutionAction(execution.id, "artifacts")}
                >
                  <input
                    type="hidden"
                    name="executionId"
                    value={execution.id}
                  />
                  <button
                    type="submit"
                    class="rounded border p-2 text-xs font-medium transition-colors disabled:opacity-50"
                    style="border-color: var(--color-border); color: var(--color-text-secondary);"
                    title="View execution artifacts"
                    disabled={executionLoading?.id === execution.id &&
                      executionLoading?.mode === "artifacts"}
                  >
                    {#if executionLoading?.id === execution.id && executionLoading?.mode === "artifacts"}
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
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <line x1="16" y1="13" x2="8" y2="13" />
                        <line x1="16" y1="17" x2="8" y2="17" />
                      </svg>
                    {/if}
                  </button>
                </form>
                <form
                  method="POST"
                  action="?/executionStats"
                  use:enhance={enhanceExecutionAction(execution.id, "stats")}
                >
                  <input
                    type="hidden"
                    name="executionId"
                    value={execution.id}
                  />
                  <button
                    type="submit"
                    class="rounded border p-2 text-xs font-medium transition-colors disabled:opacity-50"
                    style="border-color: var(--color-border); color: var(--color-text-secondary);"
                    title="View execution stats"
                    disabled={executionLoading?.id === execution.id &&
                      executionLoading?.mode === "stats"}
                  >
                    {#if executionLoading?.id === execution.id && executionLoading?.mode === "stats"}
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
                        <line x1="12" y1="20" x2="12" y2="10" />
                        <line x1="18" y1="20" x2="18" y2="4" />
                        <line x1="6" y1="20" x2="6" y2="14" />
                      </svg>
                    {/if}
                  </button>
                </form>
                <form
                  method="POST"
                  action="?/executionDelete"
                  use:enhance={enhanceExecutionAction(execution.id, "delete")}
                >
                  <input
                    type="hidden"
                    name="executionId"
                    value={execution.id}
                  />
                  <button
                    type="submit"
                    class="rounded border p-2 text-xs font-medium transition-colors disabled:opacity-50"
                    style="border-color: rgba(239, 68, 68, 0.35); color: #dc2626;"
                    title="Delete execution"
                    disabled={executionLoading?.id === execution.id &&
                      executionLoading?.mode === "delete"}
                  >
                    {#if executionLoading?.id === execution.id && executionLoading?.mode === "delete"}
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
                        <path d="M3 6h18" />
                        <path d="M8 6V4h8v2" />
                        <path
                          d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
                        />
                        <path d="M10 11v6" />
                        <path d="M14 11v6" />
                      </svg>
                    {/if}
                  </button>
                </form>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</section>

{#snippet goalTab()}
  {#if meta.goalHtml}
    <div
      class="prose dark:prose-invert max-w-none text-sm"
      style="color: var(--color-text);"
    >
      {@html meta.goalHtml}
    </div>
  {:else}
    <p class="text-sm italic" style="color: var(--color-text-secondary);">
      No goal defined.
    </p>
  {/if}
{/snippet}

{#snippet entitiesTab()}
  {#if meta.entities.length > 0}
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {#each meta.entities as entity, i}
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
                  ? safeJsonStringify(value)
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
    {#if meta.subTasks.length > 0}
      <div class="space-y-2">
        {#each meta.subTasks as task, i}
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
                        ? safeJsonStringify(value)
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

    {#if meta.synthesisPlan}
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
        {#if typeof meta.synthesisPlan === "string"}
          <p class="text-sm leading-relaxed" style="color: var(--color-text);">
            {meta.synthesisPlan}
          </p>
        {:else}
            <pre
              class="overflow-x-auto text-xs leading-relaxed"
              style="color: var(--color-text);">{safeJsonStringify(
                meta.synthesisPlan,
              )}</pre>
        {/if}
      </div>
    {/if}
  </div>
{/snippet}

{#snippet graphTab()}
  {#if meta.blueprintMermaidCode}
    <MermaidDiagram code={meta.blueprintMermaidCode} />
  {:else}
    <p class="text-sm italic" style="color: var(--color-text-secondary);">
      No graph data available.
    </p>
  {/if}
{/snippet}

{#snippet otherTab()}
  <div class="space-y-4">
    {#if meta.validation}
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
          {#each Object.entries(meta.validation) as [key, value]}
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
                    <pre class="overflow-x-auto">{safeJsonStringify(value)}</pre>
                {:else}
                  {String(value)}
                {/if}
              </dd>
            </div>
          {/each}
        </dl>
      </div>
    {/if}

    {#if meta.clarificationQuery}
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
        {#if typeof meta.clarificationQuery === "string"}
          <p class="text-sm leading-relaxed" style="color: var(--color-text);">
            {meta.clarificationQuery}
          </p>
        {:else}
            <pre
              class="overflow-x-auto text-xs leading-relaxed"
              style="color: var(--color-text);">{safeJsonStringify(
                meta.clarificationQuery,
              )}</pre>
        {/if}
      </div>
    {/if}

    {#if !meta.validation && !meta.clarificationQuery}
      <p class="text-sm italic" style="color: var(--color-text-secondary);">
        No additional information available.
      </p>
    {/if}
  </div>
{/snippet}

{#snippet statsTab()}
  <div class="space-y-4">
    {#if meta.usage || meta.costUsd !== null}
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {#if meta.usage?.promptTokens != null}
          <div
            class="rounded-lg border p-3 text-center"
            style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
          >
            <p
              class="text-lg font-bold tabular-nums"
              style="color: var(--color-text);"
            >
              {meta.usage.promptTokens.toLocaleString()}
            </p>
            <p class="text-xs" style="color: var(--color-text-secondary);">
              Prompt Tokens
            </p>
          </div>
        {/if}
        {#if meta.usage?.completionTokens != null}
          <div
            class="rounded-lg border p-3 text-center"
            style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
          >
            <p
              class="text-lg font-bold tabular-nums"
              style="color: var(--color-text);"
            >
              {meta.usage.completionTokens.toLocaleString()}
            </p>
            <p class="text-xs" style="color: var(--color-text-secondary);">
              Completion Tokens
            </p>
          </div>
        {/if}
        {#if meta.usage?.totalTokens != null}
          <div
            class="rounded-lg border p-3 text-center"
            style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
          >
            <p
              class="text-lg font-bold tabular-nums"
              style="color: var(--color-text);"
            >
              {meta.usage.totalTokens.toLocaleString()}
            </p>
            <p class="text-xs" style="color: var(--color-text-secondary);">
              Total Tokens
            </p>
          </div>
        {/if}
        {#if meta.totalCost !== null}
          <div
            class="rounded-lg border p-3 text-center"
            style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
          >
            <p
              class="text-lg font-bold tabular-nums"
              style="color: var(--color-primary);"
            >
              ${meta.totalCost.toFixed(4)}
            </p>
            <p class="text-xs" style="color: var(--color-text-secondary);">
              Cost (USD)
            </p>
          </div>
        {/if}
      </div>
    {/if}

    {#if meta.planningAttempts.length > 0}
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
              {#each meta.planningAttempts as stat, i}
                <tr class="border-t" style="border-color: var(--color-border);">
                  <td
                    class="px-3 py-2 font-medium"
                    style="color: var(--color-text);"
                    >{stat.attempt ?? i + 1}</td
                  >

                  <td
                    class="px-3 py-2 font-mono"
                    style="color: var(--color-text);"
                    >{stat.generationStats.model ?? "-"}</td
                  >
                  <td
                    class="px-3 py-2 font-mono"
                    style="color: var(--color-text);"
                    >{stat.generationStats.generation_time != null
                      ? `${(stat.generationStats?.generation_time / 1000).toFixed(2)}s`
                      : "-"}</td
                  >
                  <td
                    class="px-3 py-2 text-right tabular-nums"
                    style="color: var(--color-text);"
                  >
                    {stat.generationStats.total_cost != null
                      ? `$${stat.generationStats.total_cost.toFixed(4)}`
                      : "-"}
                  </td>
                  <td
                    class="px-3 py-2 text-right tabular-nums"
                    style="color: var(--color-text);"
                  >
                    {stat.usage?.totalTokens?.toLocaleString() ?? "-"}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    {/if}

    {#if !meta.usage && meta.costUsd === null && meta.planningAttempts.length === 0}
      <p class="text-sm italic" style="color: var(--color-text-secondary);">
        No statistics available.
      </p>
    {/if}
  </div>
{/snippet}

<!-- Delete Confirmation Modal -->
<PlanDeleteModal bind:open={showDeleteConfirm} />
