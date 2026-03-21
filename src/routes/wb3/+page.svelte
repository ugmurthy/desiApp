<script lang="ts">
        import { enhance } from '$app/forms';
        import { goto, invalidateAll } from '$app/navigation';
        import { CopyDownloadActions, Tooltip } from '$lib/components';
        import { toastStore } from '$lib/stores/toast';
        import { convertLocalCronToUtcForSubmission } from '$lib/utils/cron-display';
        import { parseSSEEvents, renderMarkdown } from '$lib/utils/plan-metadata.svelte';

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
                totalUsage?: {
                        totalTokens?: number;
                };
                total_usage?: {
                        totalTokens?: number;
                        total_tokens?: number;
                };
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

        type StreamStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error';
        type ResultTab = 'synthesis' | 'artifacts' | 'trace';

        const MAX_FILES = 5;
		const EXECUTION_BOOTSTRAP_INTERVAL_MS = 2000;
		const MAX_EXECUTION_BOOTSTRAP_ATTEMPTS = 15;
                const STREAM_RETRY_DELAY_MS = 1500;
                const MAX_STREAM_RETRY_ATTEMPTS = 6;
                const STREAM_RETRYABLE_HTTP_STATUSES = new Set([404, 409, 425, 429, 502, 503, 504]);

        let { data, form } = $props();

        let goalText = $state('');
        let clarificationResponse = $state('');
        let selectedFiles = $state<File[]>([]);
        let selectedAgentName = $state('DecomposerV8');
        let provider = $state('');
        let model = $state('');
        let showAdvanced = $state(false);
        let showScheduleInput = $state(false);
        let localCronSchedule = $state('');
        let localTimeZone = $state('UTC');
        let localUtcOffsetMinutes = $state(0);

        let currentDagId = $state<string | null>(null);
        let clarificationQuery = $state<string | null>(null);
        let clarificationGoalText = $state('');

        let streamExecutionId = $state<string | null>(null);
        let streamStatus = $state<StreamStatus>('idle');
        let streamEvents = $state<
                {
                        id: number;
                        timestamp: string;
                        type: string;
                        data: string;
                }[]
        >([]);
        let streamAbort: AbortController | null = null;

        let activeTab = $state<ResultTab>('synthesis');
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

        let agentNames = $derived((data.agentNames ?? []) as string[]);
        let pageError = $derived((data.error as string | null) ?? null);

        function toTimestamp(value: unknown): number {
                if (typeof value !== 'string') return 0;
                const parsed = Date.parse(value);
                return Number.isFinite(parsed) ? parsed : 0;
        }

        let executions = $derived.by(() => {
                const list = [
                        ...(((data.executions ?? []) as ExecutionView[]) ?? []),
                ];
                list.sort((a, b) => toTimestamp(b.startedAt) - toTimestamp(a.startedAt));
                return list;
        });

        let latestExecution = $derived(executions[0] ?? null);
        let isClarificationMode = $derived(Boolean(currentDagId && clarificationQuery));
        let hasStream = $derived(streamStatus !== 'idle' || streamEvents.length > 0);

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
                if (!latestExecution) {
                        return '*No execution yet. Submit a task to see synthesis and artifacts here.*';
                }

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
                                typeof synthesis === 'string'
                                        ? synthesis
                                        : `\n\`\`\`json\n${safeJsonStringify(synthesis)}\n\`\`\`\n`;
                        sections.push(`## Synthesis\n\n${content}`);
                }

                if (finalResult != null) {
                        const content =
                                typeof finalResult === 'string'
                                        ? finalResult
                                        : `\n\`\`\`json\n${safeJsonStringify(finalResult)}\n\`\`\`\n`;
                        sections.push(`## Final Result\n\n${content}`);
                }

                if (sections.length === 0) {
                        sections.push('*Execution finished but no synthesis payload was returned.*');
                }

                return sections.join('\n\n');
        });

        let resultHtml = $derived(renderMarkdown(resultMarkdown));

        const streamBadges: Record<StreamStatus, { label: string; bg: string; text: string }> = {
                idle: { label: 'Idle', bg: 'rgba(148, 163, 184, 0.12)', text: '#64748b' },
                connecting: { label: 'Connecting', bg: 'rgba(234, 179, 8, 0.12)', text: '#ca8a04' },
                open: { label: 'Live', bg: 'rgba(34, 197, 94, 0.12)', text: '#16a34a' },
                closed: { label: 'Completed', bg: 'rgba(148, 163, 184, 0.12)', text: '#64748b' },
                error: { label: 'Error', bg: 'rgba(239, 68, 68, 0.12)', text: '#dc2626' },
        };
        let streamBadge = $derived(streamBadges[streamStatus]);

        const executionStatusBadges: Record<string, { bg: string; text: string }> = {
                pending: { bg: 'rgba(234, 179, 8, 0.12)', text: '#ca8a04' },
                running: { bg: 'rgba(59, 130, 246, 0.12)', text: '#2563eb' },
                waiting: { bg: 'rgba(234, 179, 8, 0.12)', text: '#ca8a04' },
                completed: { bg: 'rgba(34, 197, 94, 0.12)', text: '#16a34a' },
                success: { bg: 'rgba(34, 197, 94, 0.12)', text: '#16a34a' },
                failed: { bg: 'rgba(239, 68, 68, 0.12)', text: '#dc2626' },
                cancelled: { bg: 'rgba(239, 68, 68, 0.12)', text: '#dc2626' },
                suspended: { bg: 'rgba(234, 179, 8, 0.12)', text: '#ca8a04' },
        };

        function safeJsonStringify(value: unknown): string {
                try {
                        return JSON.stringify(value, null, 2);
                } catch {
                        return '"[unserializable value]"';
                }
        }

        function normalizeStatus(status: string | undefined): string {
                return (status ?? 'unknown').toLowerCase();
        }

        function getExecutionBadge(status: string | undefined): { bg: string; text: string } {
                return (
                        executionStatusBadges[normalizeStatus(status)] ?? {
                                bg: 'rgba(148, 163, 184, 0.12)',
                                text: '#64748b',
                        }
                );
        }

        function formatDate(value: string | undefined): string {
                if (!value) return '—';
                try {
                        return new Date(value).toLocaleString();
                } catch {
                        return value;
                }
        }

        function formatDuration(ms: number | undefined): string {
                if (ms == null) return '—';
                if (ms < 1000) return `${ms}ms`;
                if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
                const mins = Math.floor(ms / 60000);
                const secs = Math.round((ms % 60000) / 1000);
                return `${mins}m ${secs}s`;
        }

        function formatCost(cost: number | undefined): string {
                if (typeof cost !== 'number' || Number.isNaN(cost)) return '—';
                return `$${cost.toFixed(4)}`;
        }

        function getTokenCount(execution: ExecutionView | null): string {
                if (!execution) return '—';
                const total =
                        execution.totalUsage?.totalTokens ??
                        execution.total_usage?.totalTokens ??
                        execution.total_usage?.total_tokens;
                if (typeof total !== 'number') return '—';
                return total.toLocaleString();
        }

        function shouldRetryStreamStatus(status: number): boolean {
                return STREAM_RETRYABLE_HTTP_STATUSES.has(status);
        }

        function waitForRetry(ms: number, signal: AbortSignal): Promise<void> {
                return new Promise((resolve) => {
                        const timeout = setTimeout(() => {
                                signal.removeEventListener('abort', onAbort);
                                resolve();
                        }, ms);

                        const onAbort = () => {
                                clearTimeout(timeout);
                                resolve();
                        };

                        signal.addEventListener('abort', onAbort, { once: true });
                });
        }

        function resetSelectedFiles(): void {
                selectedFiles = [];
                if (fileInput) {
                        fileInput.value = '';
                }
        }

        function clearDraft(): void {
                goalText = '';
                provider = '';
                model = '';
                localCronSchedule = '';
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
                        selectedFiles.map((file) => `${file.name}-${file.size}-${file.lastModified}`)
                );

                for (const file of incoming) {
                        const key = `${file.name}-${file.size}-${file.lastModified}`;
                        if (existingKeys.has(key)) continue;
                        selectedFiles = [...selectedFiles, file].slice(0, MAX_FILES);
                        existingKeys.add(key);
                }

                if (selectedFiles.length >= MAX_FILES && incoming.length > 0) {
                        toastStore.addToast({
                                variant: 'error',
                                title: `Only ${MAX_FILES} files can be attached at once`,
                        });
                }

                input.value = '';
        }

        function removeFile(index: number): void {
                selectedFiles = selectedFiles.filter((_, fileIndex) => fileIndex !== index);
        }

        function parseTraceSteps(payload: Record<string, unknown>): TraceStepView[] {
                const rawSteps =
                        (payload.sub_steps as unknown[]) ??
                        (payload.subSteps as unknown[]) ??
                        (payload.steps as unknown[]) ??
                        [];

                if (!Array.isArray(rawSteps)) return [];

                return rawSteps.map((step, index) => {
                        if (!step || typeof step !== 'object') {
                                return {
                                        title: `Step ${index + 1}`,
                                        status: null,
                                        result: typeof step === 'string' ? step : safeJsonStringify(step),
                                        details: null,
                                };
                        }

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
                                                : typeof result === 'string'
                                                        ? result
                                                        : safeJsonStringify(result),
                                details: Object.keys(details).length > 0 ? details : null,
                        };
                });
        }

        function openResultsTab(tab: ResultTab): void {
                activeTab = tab;
                if (tab === 'artifacts') {
                        requestArtifacts();
                }
                if (tab === 'trace') {
                        requestTrace();
                }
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

        $effect(() => {
                if (agentNames.length === 0) return;
                if (!agentNames.includes(selectedAgentName)) {
                        selectedAgentName = agentNames[0] ?? 'DecomposerV8';
                }
        });

        $effect(() => {
                if (typeof window === 'undefined') return;
                localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local time';
                localUtcOffsetMinutes = -new Date().getTimezoneOffset();
        });

        $effect(() => {
                currentDagId = (data.dagId as string | null) ?? null;
                clarificationQuery = (data.clarificationQuery as string | null) ?? null;
                clarificationGoalText = (data.clarificationGoalText as string) ?? '';
        });

        $effect(() => {
                const incomingExecutionId = (data.activeExecutionId as string | null) ?? null;
                if (!streamExecutionId && incomingExecutionId) {
                        streamExecutionId = incomingExecutionId;
						executionBootstrapAttempts = 0;
				}
		});

		$effect(() => {
				if (typeof window === 'undefined') return;

				if (!currentDagId || streamExecutionId || isClarificationMode) {
						executionBootstrapDagId = null;
						executionBootstrapAttempts = 0;
						return;
				}

				if (executionBootstrapDagId !== currentDagId) {
						executionBootstrapDagId = currentDagId;
						executionBootstrapAttempts = 0;
				}

				if (executionBootstrapAttempts >= MAX_EXECUTION_BOOTSTRAP_ATTEMPTS) {
						return;
				}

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

                const key = `${incoming.action ?? 'none'}:${incoming.status ?? 'none'}:${incoming.dagId ?? ''}:${incoming.executionId ?? ''}:${incoming.error ?? ''}`;
                if (lastHandledFormKey === key) return;
                lastHandledFormKey = key;

                if (incoming.error) {
                        isSubmittingTask = false;
                        isSubmittingClarification = false;
                        isLoadingArtifacts = false;
                        isLoadingTrace = false;
                        formError = incoming.error;
                        toastStore.addToast({ variant: 'error', title: incoming.error });
                        return;
                }

                if (incoming.action === 'createExecute' || incoming.action === 'resumeClarification') {
                        isSubmittingTask = false;
                        isSubmittingClarification = false;
                        formError = null;

                        if (incoming.action === 'createExecute') {
                                clearDraft();
                        }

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
                                activeTab = 'synthesis';
								executionBootstrapAttempts = 0;
						} else if (incoming.dagId && !incoming.clarificationQuery) {
								void invalidateAll();
						}

						if (incoming.status === 'success' && !incoming.executionId) {
								invalidateAll();
                        }

                        const title =
                                incoming.action === 'resumeClarification'
                                        ? 'Clarification submitted'
                                        : 'Task submitted';
                        toastStore.addToast({ variant: 'success', title });
                }

                if (incoming.action === 'viewArtifacts' && incoming.executionId) {
                        artifactsByExecution = {
                                ...artifactsByExecution,
                                [incoming.executionId]: incoming.artifacts ?? [],
                        };
                        isLoadingArtifacts = false;
                }

                if (incoming.action === 'viewTrace' && incoming.executionId) {
                        const parsed = incoming.payload ? parseTraceSteps(incoming.payload) : [];
                        traceByExecution = {
                                ...traceByExecution,
                                [incoming.executionId]: parsed,
                        };
                        isLoadingTrace = false;
                }
        });

        $effect(() => {
                if (typeof window === 'undefined') return;

                if (!streamExecutionId) {
                        streamStatus = 'idle';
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
                streamStatus = 'connecting';
                streamEvents = [];

                const url = `/api/v2/executions/${streamExecutionId}/events`;

                (async () => {
                        let streamAttempt = 0;
                        while (!controller.signal.aborted) {
                                try {
                                        const response = await fetch(url, {
                                                signal: controller.signal,
                                        });
                                        if (!response.ok || !response.body) {
                                                const retryable = shouldRetryStreamStatus(response.status);
                                                if (retryable && streamAttempt < MAX_STREAM_RETRY_ATTEMPTS) {
                                                        streamAttempt += 1;
                                                        streamStatus = 'connecting';
                                                        await waitForRetry(STREAM_RETRY_DELAY_MS, controller.signal);
                                                        continue;
                                                }

                                                if (retryable) {
                                                        streamStatus = 'closed';
                                                        await invalidateAll();
                                                        return;
                                                }

                                                streamStatus = 'error';
                                                streamExecutionId = null;
                                                await invalidateAll();
                                                return;
                                        }

                                        streamStatus = 'open';
                                        streamAttempt = 0;
                                        const reader = response.body.getReader();
                                        const decoder = new TextDecoder();
                                        let sseBuffer = '';

                                        while (true) {
                                                const { done, value } = await reader.read();
                                                if (done) break;
                                                const chunk = decoder.decode(value, { stream: true });
                                                const { events, remaining } = parseSSEEvents(chunk, sseBuffer);
                                                sseBuffer = remaining;

                                                for (const event of events) {
                                                        let formatted = event.data;
                                                        try {
                                                                const parsed = JSON.parse(event.data);
                                                                formatted = JSON.stringify(parsed, null, 2);
                                                        } catch {
                                                                formatted = event.data;
                                                        }

                                                        streamEvents = [
                                                                {
                                                                        id: streamEvents.length + 1,
                                                                        timestamp: new Date().toLocaleTimeString(),
                                                                        type: event.type,
                                                                        data: formatted,
                                                                },
                                                                ...streamEvents,
                                                        ].slice(0, 50);
                                                }
                                        }

                                        streamStatus = 'closed';
                                        await invalidateAll();
                                        return;
                                } catch (err) {
                                        if (err instanceof DOMException && err.name === 'AbortError') {
                                                streamStatus = 'closed';
                                                return;
                                        }

                                        if (streamAttempt < MAX_STREAM_RETRY_ATTEMPTS) {
                                                streamAttempt += 1;
                                                streamStatus = 'connecting';
                                                await waitForRetry(STREAM_RETRY_DELAY_MS, controller.signal);
                                                continue;
                                        }

                                        streamStatus = 'closed';
                                        await invalidateAll();
                                        return;
                                }
                        }
                })();

                return () => {
                        controller.abort();
                        if (streamAbort === controller) {
                                streamAbort = null;
                        }
                };
        });
</script>

<section class="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                        <h1 class="text-2xl font-bold" style="color: var(--color-text);">
                                Agent Workbench
                        </h1>
                        <p class="text-sm" style="color: var(--color-text-secondary);">
                                Create, execute, clarify, and monitor one task from a single screen.
                        </p>
                </div>
                <a
                        href="/plans"
                        class="rounded-lg border px-3 py-2 text-sm font-medium"
                        style="border-color: var(--color-border); color: var(--color-text-secondary);"
                >
                        Open Plan Manager
                </a>
        </div>

        {#if pageError}
                <div
                        class="mb-6 rounded-xl border p-4 text-sm"
                        style="border-color: rgba(239, 68, 68, 0.35); color: #dc2626; background-color: rgba(239, 68, 68, 0.08);"
                >
                        {pageError}
                </div>
        {/if}

        <div class="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
                <div class="space-y-6">
                        <div
                                class="rounded-2xl border p-4 sm:p-5"
                                style="border-color: var(--color-border); background-color: var(--color-bg);"
                        >
                                {#if isClarificationMode}
                                        <h2 class="text-base font-semibold" style="color: var(--color-text);">
                                                Clarification Required
                                        </h2>
                                        <p class="mt-1 text-sm" style="color: var(--color-text-secondary);">
                                                Answer this to continue execution.
                                        </p>

                                        {#if formError}
                                                <div
                                                        class="mt-3 rounded-lg border px-3 py-2 text-sm"
                                                        style="border-color: rgba(239, 68, 68, 0.35); color: #dc2626; background-color: rgba(239, 68, 68, 0.08);"
                                                >
                                                        {formError}
                                                </div>
                                        {/if}

                                        <div
                                                class="mt-4 rounded-lg border p-3 text-sm"
                                                style="border-color: var(--color-primary); background-color: rgba(99, 102, 241, 0.08); color: var(--color-text);"
                                        >
                                                {clarificationQuery}
                                        </div>

                                        {#if clarificationGoalText}
                                                <textarea
                                                        rows="4"
                                                        readonly
                                                        value={clarificationGoalText}
                                                        class="mt-3 w-full resize-none rounded-lg border px-3 py-2 text-sm"
                                                        style="border-color: var(--color-border); background-color: var(--color-bg-secondary); color: var(--color-text-secondary);"
                                                ></textarea>
                                        {/if}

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
                                                class="mt-3"
                                        >
                                                <input type="hidden" name="dagId" value={currentDagId ?? ''} />
                                                <textarea
                                                        name="userResponse"
                                                        rows="5"
                                                        bind:value={clarificationResponse}
                                                        placeholder="Provide additional details so the agent can continue..."
                                                        class="w-full resize-none rounded-lg border px-3 py-2 text-sm"
                                                        style="border-color: var(--color-border); background-color: var(--color-bg); color: var(--color-text);"
                                                ></textarea>

                                                <div class="mt-3 flex items-center justify-end">
                                                        <Tooltip text="Submit clarification" position="top">
                                                                <button
                                                                        type="submit"
                                                                        class="inline-flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-105 disabled:opacity-50"
                                                                        style="background-color: var(--color-primary); color: #ffffff;"
                                                                        disabled={isSubmittingClarification || !clarificationResponse.trim()}
                                                                        aria-label="Submit clarification"
                                                                >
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
                                                                                <path d="M22 2 11 13" />
                                                                                <path d="M22 2 15 22 11 13 2 9z" />
                                                                        </svg>
                                                                </button>
                                                        </Tooltip>
                                                </div>
                                        </form>
                                {:else}
                                        <h2 class="text-base font-semibold" style="color: var(--color-text);">
                                                New Execution Request
                                        </h2>
                                        <p class="mt-1 text-sm" style="color: var(--color-text-secondary);">
                                                Text-first request with optional file context.
                                        </p>

                                        {#if formError}
                                                <div
                                                        class="mt-3 rounded-lg border px-3 py-2 text-sm"
                                                        style="border-color: rgba(239, 68, 68, 0.35); color: #dc2626; background-color: rgba(239, 68, 68, 0.08);"
                                                >
                                                        {formError}
                                                </div>
                                        {/if}

                                        <form
                                                method="POST"
                                                action="?/createExecute"
                                                use:enhance={({ formData, cancel }) => {
                                                        isSubmittingTask = true;
                                                        formError = null;
                                                        formData.delete('attachments');
                                                        for (const file of selectedFiles) {
                                                                formData.append('attachments', file);
                                                        }

                                                        const cronInput = localCronSchedule.trim();
                                                        if (cronInput) {
                                                                const converted = convertLocalCronToUtcForSubmission(
                                                                        cronInput,
                                                                        localUtcOffsetMinutes
                                                                );
                                                                if (!converted.cronScheduleUtc || converted.error) {
                                                                        cancel();
                                                                        isSubmittingTask = false;
                                                                        showScheduleInput = true;
                                                                        const errorMessage =
                                                                                converted.error ??
                                                                                'Unable to convert cron schedule to UTC.';
                                                                        formError = errorMessage;
                                                                        toastStore.addToast({
                                                                                variant: 'error',
                                                                                title: errorMessage,
                                                                        });
                                                                        return;
                                                                }

                                                                formData.set('cronSchedule', converted.cronScheduleUtc);
                                                                formData.set('scheduleActive', 'true');
                                                        }

                                                        return async ({ update }) => {
                                                                await update({ reset: false });
                                                                isSubmittingTask = false;
                                                        };
                                                }}
                                                class="mt-4 space-y-3"
                                        >
                                                <input type="hidden" name="agentName" value={selectedAgentName} />
                                                {#if showAdvanced}
                                                        <div class="grid gap-2 sm:grid-cols-2">
                                                                <input
                                                                        name="provider"
                                                                        bind:value={provider}
                                                                        placeholder="Provider"
                                                                        class="rounded-lg border px-3 py-2 text-sm"
                                                                        style="border-color: var(--color-border); background-color: var(--color-bg); color: var(--color-text);"
                                                                />
                                                                <input
                                                                        name="model"
                                                                        bind:value={model}
                                                                        placeholder="Model"
                                                                        class="rounded-lg border px-3 py-2 text-sm"
                                                                        style="border-color: var(--color-border); background-color: var(--color-bg); color: var(--color-text);"
                                                                />
                                                        </div>
                                                {/if}

                                                {#if agentNames.length > 1}
                                                        <select
                                                                bind:value={selectedAgentName}
                                                                class="w-full rounded-lg border px-3 py-2 text-sm"
                                                                style="border-color: var(--color-border); background-color: var(--color-bg-secondary); color: var(--color-text-secondary);"
                                                                aria-label="Select agent"
                                                        >
                                                                {#each agentNames as agentName}
                                                                        <option value={agentName}>{agentName}</option>
                                                                {/each}
                                                        </select>
                                                {/if}

                                                <textarea
                                                        name="goalText"
                                                        bind:value={goalText}
                                                        rows="6"
                                                        placeholder="Describe the task for the agent..."
                                                        class="w-full resize-none rounded-xl border px-3 py-3 text-sm"
                                                        style="border-color: var(--color-border); background-color: var(--color-bg); color: var(--color-text);"
                                                ></textarea>

                                                {#if showScheduleInput}
                                                        <div
                                                                class="space-y-2 rounded-xl border px-3 py-3"
                                                                style="border-color: var(--color-border); background-color: var(--color-bg-secondary);"
                                                        >
                                                                <label
                                                                        for="local-cron-schedule"
                                                                        class="text-sm font-medium"
                                                                        style="color: var(--color-text);"
                                                                >
                                                                        Cron Schedule (Local Time)
                                                                </label>
                                                                <input
                                                                        id="local-cron-schedule"
                                                                        type="text"
                                                                        bind:value={localCronSchedule}
                                                                        placeholder="Example: 30 9 * * 1-5"
                                                                        class="w-full rounded-lg border px-3 py-2 text-sm"
                                                                        style="border-color: var(--color-border); background-color: var(--color-bg); color: var(--color-text);"
                                                                />
                                                                <p class="text-xs" style="color: var(--color-text-secondary);">
                                                                        Interpreted in {localTimeZone}, converted to UTC before submit. Supported format: 5-part cron with fixed numeric minute and hour.
                                                                </p>
                                                        </div>
                                                {/if}

                                                {#if selectedFiles.length > 0}
                                                        <div class="flex flex-wrap gap-2">
                                                                {#each selectedFiles as file, index}
                                                                        <span
                                                                                class="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs"
                                                                                style="border-color: var(--color-border); color: var(--color-text-secondary); background-color: var(--color-bg-secondary);"
                                                                        >
                                                                                {file.name}
                                                                                <button
                                                                                        type="button"
                                                                                        class="inline-flex h-4 w-4 items-center justify-center rounded-full"
                                                                                        style="color: var(--color-text-secondary);"
                                                                                        onclick={() => removeFile(index)}
                                                                                        aria-label="Remove file"
                                                                                >
                                                                                        <svg
                                                                                                xmlns="http://www.w3.org/2000/svg"
                                                                                                width="12"
                                                                                                height="12"
                                                                                                viewBox="0 0 24 24"
                                                                                                fill="none"
                                                                                                stroke="currentColor"
                                                                                                stroke-width="2"
                                                                                                stroke-linecap="round"
                                                                                                stroke-linejoin="round"
                                                                                        >
                                                                                                <path d="M18 6 6 18" />
                                                                                                <path d="m6 6 12 12" />
                                                                                        </svg>
                                                                                </button>
                                                                        </span>
                                                                {/each}
                                                        </div>
                                                {/if}

                                                <input
                                                        bind:this={fileInput}
                                                        type="file"
                                                        accept="text/*,image/*,.pdf,application/pdf"
                                                        multiple
                                                        class="hidden"
                                                        onchange={handleFileSelection}
                                                />

                                                <div class="flex items-center justify-between">
                                                        <p class="text-xs" style="color: var(--color-text-secondary);">
                                                                Upload text, image, or PDF files · max {MAX_FILES} files
                                                        </p>
                                                        <div class="flex items-center gap-2">
                                                                <Tooltip text="Attach files" position="top">
                                                                        <button
                                                                                type="button"
                                                                                class="inline-flex h-10 w-10 items-center justify-center rounded-full border"
                                                                                style="border-color: var(--color-border); color: var(--color-text-secondary);"
                                                                                onclick={openFilePicker}
                                                                                aria-label="Attach files"
                                                                        >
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
                                                                                        <path d="M12.586 12.586a2 2 0 1 0 2.828 2.828l5.657-5.657a4 4 0 1 0-5.657-5.657l-6.364 6.364a6 6 0 1 0 8.485 8.485L22 14" />
                                                                                </svg>
                                                                        </button>
                                                                </Tooltip>
                                                                <Tooltip text="Schedule with cron" position="top">
                                                                        <button
                                                                                type="button"
                                                                                class="inline-flex h-10 w-10 items-center justify-center rounded-full border"
                                                                                style="border-color: var(--color-border); color: {showScheduleInput ? 'var(--color-primary)' : 'var(--color-text-secondary)'};"
                                                                                onclick={() => {
                                                                                        showScheduleInput = !showScheduleInput;
                                                                                }}
                                                                                aria-label="Toggle cron schedule"
                                                                        >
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
                                                                                        <circle cx="12" cy="12" r="9" />
                                                                                        <path d="M12 7v5l3 2" />
                                                                                </svg>
                                                                        </button>
                                                                </Tooltip>
                                                                <Tooltip text="Advanced model options" position="top">
                                                                        <button
                                                                                type="button"
                                                                                class="inline-flex h-10 w-10 items-center justify-center rounded-full border"
                                                                                style="border-color: var(--color-border); color: var(--color-text-secondary);"
                                                                                onclick={() => {
                                                                                        showAdvanced = !showAdvanced;
                                                                                }}
                                                                                aria-label="Toggle advanced options"
                                                                        >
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
                                                                                        <path d="M12 20h9" />
                                                                                        <path d="M12 4h9" />
                                                                                        <path d="M4 9h16" />
                                                                                        <path d="M4 15h16" />
                                                                                        <path d="M8 4v5" />
                                                                                        <path d="M16 15v5" />
                                                                                </svg>
                                                                        </button>
                                                                </Tooltip>
                                                                <Tooltip text="Clear draft" position="top">
                                                                        <button
                                                                                type="button"
                                                                                class="inline-flex h-10 w-10 items-center justify-center rounded-full border"
                                                                                style="border-color: var(--color-border); color: var(--color-text-secondary);"
                                                                                onclick={clearDraft}
                                                                                aria-label="Clear draft"
                                                                        >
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
                                                                                        <path d="M3 6h18" />
                                                                                        <path d="M8 6V4h8v2" />
                                                                                        <path d="m19 6-1 14H6L5 6" />
                                                                                </svg>
                                                                        </button>
                                                                </Tooltip>
                                                                <Tooltip text="Create and execute" position="top">
                                                                        <button
                                                                                type="submit"
                                                                                class="inline-flex h-10 w-10 items-center justify-center rounded-full transition-transform hover:scale-105 disabled:opacity-50"
                                                                                style="background-color: var(--color-primary); color: #ffffff;"
                                                                                disabled={isSubmittingTask || !goalText.trim()}
                                                                                aria-label="Create and execute"
                                                                        >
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
                                                                                        <path d="M22 2 11 13" />
                                                                                        <path d="M22 2 15 22 11 13 2 9z" />
                                                                                </svg>
                                                                        </button>
                                                                </Tooltip>
                                                        </div>
                                                </div>
                                        </form>
                                {/if}
                        </div>
                </div>

                <div class="space-y-6">
                        <div
                                class="rounded-2xl border p-4 sm:p-5"
                                style="border-color: var(--color-border); background-color: var(--color-bg);"
                        >
                                <div class="mb-4 flex items-center justify-between gap-2">
                                        <h2 class="text-base font-semibold" style="color: var(--color-text);">
                                                Realtime Monitoring
                                        </h2>
                                        <span
                                                class="rounded-full px-3 py-1 text-xs font-medium"
                                                style="background-color: {streamBadge.bg}; color: {streamBadge.text};"
                                        >
                                                {streamBadge.label}
                                        </span>
                                </div>

                                {#if streamExecutionId}
                                        <p class="mb-3 text-xs" style="color: var(--color-text-secondary);">
                                                Execution ID: <span class="font-mono">{streamExecutionId}</span>
                                        </p>
                                {/if}

                                {#if hasStream}
                                        {#if streamEvents.length === 0}
                                                <p class="text-sm italic" style="color: var(--color-text-secondary);">
                                                        Waiting for live events...
                                                </p>
                                        {:else}
                                                <div class="max-h-[22rem] space-y-2 overflow-y-auto">
                                                        {#each streamEvents as event}
                                                                <div
                                                                        class="rounded-lg border px-3 py-2"
                                                                        style="border-color: var(--color-border);"
                                                                >
                                                                        <div
                                                                                class="mb-1 flex items-center justify-between text-xs"
                                                                                style="color: var(--color-text-secondary);"
                                                                        >
                                                                                <span>{event.timestamp}</span>
                                                                                <span class="font-mono uppercase">{event.type}</span>
                                                                        </div>
                                                                        <pre
                                                                                class="overflow-x-auto text-xs"
                                                                                style="color: var(--color-text);"
                                                                        >{event.data}</pre>
                                                                </div>
                                                        {/each}
                                                </div>
                                        {/if}
                                {:else}
                                        <p class="text-sm italic" style="color: var(--color-text-secondary);">
                                                Submit a task to start streaming execution progress.
                                        </p>
                                {/if}
                        </div>

                        <div
                                class="rounded-2xl border p-4 sm:p-5"
                                style="border-color: var(--color-border); background-color: var(--color-bg);"
                        >
                                <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                                <h2 class="text-base font-semibold" style="color: var(--color-text);">
                                                        Final Results
                                                </h2>
                                                {#if latestExecution}
                                                        {@const badge = getExecutionBadge(latestExecution.status)}
                                                        <div class="mt-2 flex flex-wrap items-center gap-2 text-xs">
                                                                <span
                                                                        class="rounded-full px-2 py-0.5 font-medium capitalize"
                                                                        style="background-color: {badge.bg}; color: {badge.text};"
                                                                >
                                                                        {latestExecution.status ?? 'unknown'}
                                                                </span>
                                                                <span style="color: var(--color-text-secondary);">
                                                                        Started {formatDate(latestExecution.startedAt)}
                                                                </span>
                                                                <span style="color: var(--color-text-secondary);">
                                                                        Duration {formatDuration(latestExecution.durationMs)}
                                                                </span>
                                                                <span style="color: var(--color-text-secondary);">
                                                                        Cost {formatCost(latestExecution.totalCostUsd)}
                                                                </span>
                                                                <span style="color: var(--color-text-secondary);">
                                                                        Tokens {getTokenCount(latestExecution)}
                                                                </span>
                                                        </div>
                                                {/if}
                                        </div>
                                        {#if currentDagId}
                                                <a
                                                        href="/runs/{currentDagId}"
                                                        class="text-xs font-medium"
                                                        style="color: var(--color-primary);"
                                                >
                                                        Open full run history
                                                </a>
                                        {/if}
                                </div>

                                {#if latestExecution}
                                        <div class="mb-4 flex items-center gap-2">
                                                <Tooltip text="Synthesis" position="top">
                                                        <button
                                                                type="button"
                                                                class="inline-flex h-9 w-9 items-center justify-center rounded-full border"
                                                                style="
                                                                        border-color: {activeTab === 'synthesis' ? 'var(--color-primary)' : 'var(--color-border)'};
                                                                        color: {activeTab === 'synthesis' ? 'var(--color-primary)' : 'var(--color-text-secondary)'};
                                                                "
                                                                onclick={() => openResultsTab('synthesis')}
                                                                aria-label="Show synthesis"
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
                                                                        <path d="M12 3v4" />
                                                                        <path d="M12 17v4" />
                                                                        <path d="M4.22 4.22 7 7" />
                                                                        <path d="m17 17 2.78 2.78" />
                                                                        <path d="M1 12h4" />
                                                                        <path d="M19 12h4" />
                                                                        <path d="M4.22 19.78 7 17" />
                                                                        <path d="m17 7 2.78-2.78" />
                                                                </svg>
                                                        </button>
                                                </Tooltip>
                                                <Tooltip text="Artifacts" position="top">
                                                        <button
                                                                type="button"
                                                                class="inline-flex h-9 w-9 items-center justify-center rounded-full border"
                                                                style="
                                                                        border-color: {activeTab === 'artifacts' ? 'var(--color-primary)' : 'var(--color-border)'};
                                                                        color: {activeTab === 'artifacts' ? 'var(--color-primary)' : 'var(--color-text-secondary)'};
                                                                "
                                                                onclick={() => openResultsTab('artifacts')}
                                                                aria-label="Show artifacts"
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
                                                                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                                                        <path d="M14 2v6h6" />
                                                                        <path d="M16 13H8" />
                                                                        <path d="M16 17H8" />
                                                                </svg>
                                                        </button>
                                                </Tooltip>
                                                <Tooltip text="Execution trace" position="top">
                                                        <button
                                                                type="button"
                                                                class="inline-flex h-9 w-9 items-center justify-center rounded-full border"
                                                                style="
                                                                        border-color: {activeTab === 'trace' ? 'var(--color-primary)' : 'var(--color-border)'};
                                                                        color: {activeTab === 'trace' ? 'var(--color-primary)' : 'var(--color-text-secondary)'};
                                                                "
                                                                onclick={() => openResultsTab('trace')}
                                                                aria-label="Show execution trace"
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
                                                                        <path d="M8 6h13" />
                                                                        <path d="M8 12h13" />
                                                                        <path d="M8 18h13" />
                                                                        <path d="M3 6h.01" />
                                                                        <path d="M3 12h.01" />
                                                                        <path d="M3 18h.01" />
                                                                </svg>
                                                        </button>
                                                </Tooltip>
                                        </div>

                                        {#if activeTab === 'synthesis'}
                                                <div
                                                        class="prose prose-sm max-w-none"
                                                        style="color: var(--color-text);"
                                                >
                                                        {@html resultHtml}
                                                </div>
                                                <div class="mt-3 flex justify-end">
                                                        <CopyDownloadActions
                                                                text={resultMarkdown}
                                                                html={resultHtml}
                                                                title="Execution Result"
                                                        />
                                                </div>
                                        {/if}

                                        {#if activeTab === 'artifacts'}
                                                {#if isLoadingArtifacts}
                                                        <p class="text-sm italic" style="color: var(--color-text-secondary);">
                                                                Loading artifacts...
                                                        </p>
                                                {:else if currentArtifacts.length === 0}
                                                        <p class="text-sm italic" style="color: var(--color-text-secondary);">
                                                                No artifacts found for this execution.
                                                        </p>
                                                {:else}
                                                        <div class="space-y-3">
                                                                {#each currentArtifacts as artifact}
                                                                        <div
                                                                                class="rounded-lg border p-3"
                                                                                style="border-color: var(--color-border);"
                                                                        >
                                                                                <p
                                                                                        class="mb-2 truncate text-xs font-medium"
                                                                                        style="color: var(--color-text-secondary);"
                                                                                >
                                                                                        {artifact.path}
                                                                                </p>
                                                                                {#if artifact.content}
                                                                                        <pre
                                                                                                class="max-h-64 overflow-auto text-xs"
                                                                                                style="color: var(--color-text);"
                                                                                        >{artifact.content}</pre>
                                                                                {:else}
                                                                                        <p
                                                                                                class="text-xs italic"
                                                                                                style="color: var(--color-text-secondary);"
                                                                                        >
                                                                                                Artifact content unavailable
                                                                                        </p>
                                                                                {/if}
                                                                        </div>
                                                                {/each}
                                                        </div>
                                                {/if}
                                        {/if}

                                        {#if activeTab === 'trace'}
                                                {#if isLoadingTrace}
                                                        <p class="text-sm italic" style="color: var(--color-text-secondary);">
                                                                Loading execution trace...
                                                        </p>
                                                {:else if currentTrace.length === 0}
                                                        <p class="text-sm italic" style="color: var(--color-text-secondary);">
                                                                No trace steps returned for this execution.
                                                        </p>
                                                {:else}
                                                        <div class="space-y-3">
                                                                {#each currentTrace as step}
                                                                        <div
                                                                                class="rounded-lg border p-3"
                                                                                style="border-color: var(--color-border);"
                                                                        >
                                                                                <div class="mb-2 flex items-center justify-between gap-2">
                                                                                        <p class="text-sm font-medium" style="color: var(--color-text);">
                                                                                                {step.title}
                                                                                        </p>
                                                                                        {#if step.status}
                                                                                                {@const statusBadge = getExecutionBadge(step.status)}
                                                                                                <span
                                                                                                        class="rounded-full px-2 py-0.5 text-xs capitalize"
                                                                                                        style="background-color: {statusBadge.bg}; color: {statusBadge.text};"
                                                                                                >
                                                                                                        {step.status}
                                                                                                </span>
                                                                                        {/if}
                                                                                </div>

                                                                                {#if step.result}
                                                                                        <pre
                                                                                                class="mb-2 max-h-56 overflow-auto text-xs"
                                                                                                style="color: var(--color-text);"
                                                                                        >{step.result}</pre>
                                                                                {/if}

                                                                                {#if step.details}
                                                                                        <details>
                                                                                                <summary
                                                                                                        class="cursor-pointer text-xs"
                                                                                                        style="color: var(--color-text-secondary);"
                                                                                                >
                                                                                                        Step details
                                                                                                </summary>
                                                                                                <pre
                                                                                                        class="mt-2 max-h-48 overflow-auto text-xs"
                                                                                                        style="color: var(--color-text-secondary);"
                                                                                                >{safeJsonStringify(step.details)}</pre>
                                                                                        </details>
                                                                                {/if}
                                                                        </div>
                                                                {/each}
                                                        </div>
                                                {/if}
                                        {/if}
                                {:else}
                                        <p class="text-sm italic" style="color: var(--color-text-secondary);">
                                                Final synthesis and artifacts will appear here after execution starts.
                                        </p>
                                {/if}
                        </div>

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
                                <input type="hidden" name="executionId" value={latestExecution?.id ?? ''} />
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
                                <input type="hidden" name="executionId" value={latestExecution?.id ?? ''} />
                        </form>
                </div>
        </div>
</section>
