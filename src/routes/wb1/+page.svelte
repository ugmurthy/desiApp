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
	let streamEvents = $state<{ id: number; timestamp: string; type: string; data: string }[]>([]);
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
	let commandBarExpanded = $state(true);

	let agentNames = $derived((data.agentNames ?? []) as string[]);
	let pageError = $derived((data.error as string | null) ?? null);

	function toTimestamp(value: unknown): number {
		if (typeof value !== 'string') return 0;
		const parsed = Date.parse(value);
		return Number.isFinite(parsed) ? parsed : 0;
	}

	let executions = $derived.by(() => {
		const list = [...(((data.executions ?? []) as ExecutionView[]) ?? [])];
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
		if (!latestExecution) return '*No execution yet.*';
		const synthesis = latestExecution.synthesisResult ?? latestExecution.synthesis_result ?? null;
		const finalResult =
			latestExecution.result ??
			latestExecution.finalResult ??
			latestExecution.final_result ??
			latestExecution.output ??
			latestExecution.response ??
			null;
		const sections: string[] = [];
		if (synthesis != null) {
			const content = typeof synthesis === 'string' ? synthesis : `\n\`\`\`json\n${safeJsonStringify(synthesis)}\n\`\`\`\n`;
			sections.push(`## Synthesis\n\n${content}`);
		}
		if (finalResult != null) {
			const content = typeof finalResult === 'string' ? finalResult : `\n\`\`\`json\n${safeJsonStringify(finalResult)}\n\`\`\`\n`;
			sections.push(`## Final Result\n\n${content}`);
		}
		if (sections.length === 0) sections.push('*Execution finished but no synthesis payload was returned.*');
		return sections.join('\n\n');
	});

	let resultHtml = $derived(renderMarkdown(resultMarkdown));

	const streamIndicators: Record<StreamStatus, { label: string; color: string; pulse: boolean }> = {
		idle: { label: 'IDLE', color: '#64748b', pulse: false },
		connecting: { label: 'CONNECTING', color: '#eab308', pulse: true },
		open: { label: 'LIVE', color: '#22c55e', pulse: true },
		closed: { label: 'DONE', color: '#64748b', pulse: false },
		error: { label: 'ERR', color: '#ef4444', pulse: false },
	};
	let streamIndicator = $derived(streamIndicators[streamStatus]);

	const executionStatusBadges: Record<string, { bg: string; text: string }> = {
		pending: { bg: 'rgba(234, 179, 8, 0.15)', text: '#ca8a04' },
		running: { bg: 'rgba(59, 130, 246, 0.15)', text: '#2563eb' },
		waiting: { bg: 'rgba(234, 179, 8, 0.15)', text: '#ca8a04' },
		completed: { bg: 'rgba(34, 197, 94, 0.15)', text: '#16a34a' },
		success: { bg: 'rgba(34, 197, 94, 0.15)', text: '#16a34a' },
		failed: { bg: 'rgba(239, 68, 68, 0.15)', text: '#dc2626' },
		cancelled: { bg: 'rgba(239, 68, 68, 0.15)', text: '#dc2626' },
		suspended: { bg: 'rgba(234, 179, 8, 0.15)', text: '#ca8a04' },
	};

	function safeJsonStringify(value: unknown): string {
		try { return JSON.stringify(value, null, 2); } catch { return '"[unserializable]"'; }
	}
	function normalizeStatus(status: string | undefined): string {
		return (status ?? 'unknown').toLowerCase();
	}
	function getExecutionBadge(status: string | undefined): { bg: string; text: string } {
		return executionStatusBadges[normalizeStatus(status)] ?? { bg: 'rgba(148,163,184,0.12)', text: '#64748b' };
	}
	function formatDate(value: string | undefined): string {
		if (!value) return '—';
		try { return new Date(value).toLocaleString(); } catch { return value; }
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
		const total = execution.totalUsage?.totalTokens ?? execution.total_usage?.totalTokens ?? execution.total_usage?.total_tokens;
		if (typeof total !== 'number') return '—';
		return total.toLocaleString();
	}

	function shouldRetryStreamStatus(status: number): boolean {
		return STREAM_RETRYABLE_HTTP_STATUSES.has(status);
	}
	function waitForRetry(ms: number, signal: AbortSignal): Promise<void> {
		return new Promise((resolve) => {
			const timeout = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, ms);
			const onAbort = () => { clearTimeout(timeout); resolve(); };
			signal.addEventListener('abort', onAbort, { once: true });
		});
	}
	function resetSelectedFiles(): void {
		selectedFiles = [];
		if (fileInput) fileInput.value = '';
	}
	function clearDraft(): void {
		goalText = '';
		provider = '';
		model = '';
		localCronSchedule = '';
		showScheduleInput = false;
		resetSelectedFiles();
	}
	function openFilePicker(): void { fileInput?.click(); }
	function handleFileSelection(event: Event): void {
		const input = event.currentTarget as HTMLInputElement;
		const incoming = Array.from(input.files ?? []);
		if (incoming.length === 0) return;
		const existingKeys = new Set(selectedFiles.map((f) => `${f.name}-${f.size}-${f.lastModified}`));
		for (const file of incoming) {
			const key = `${file.name}-${file.size}-${file.lastModified}`;
			if (existingKeys.has(key)) continue;
			selectedFiles = [...selectedFiles, file].slice(0, MAX_FILES);
			existingKeys.add(key);
		}
		if (selectedFiles.length >= MAX_FILES) {
			toastStore.addToast({ variant: 'error', title: `Only ${MAX_FILES} files allowed` });
		}
		input.value = '';
	}
	function removeFile(index: number): void {
		selectedFiles = selectedFiles.filter((_, i) => i !== index);
	}
	function parseTraceSteps(payload: Record<string, unknown>): TraceStepView[] {
		const rawSteps = (payload.sub_steps as unknown[]) ?? (payload.subSteps as unknown[]) ?? (payload.steps as unknown[]) ?? [];
		if (!Array.isArray(rawSteps)) return [];
		return rawSteps.map((step, index) => {
			if (!step || typeof step !== 'object') {
				return { title: `Step ${index + 1}`, status: null, result: typeof step === 'string' ? step : safeJsonStringify(step), details: null };
			}
			const record = step as Record<string, unknown>;
			const title = (record.description as string) ?? (record.summary as string) ?? (record.title as string) ?? (record.name as string) ?? (record.id as string) ?? `Step ${index + 1}`;
			const status = (record.status as string) ?? null;
			const result = record.result ?? record.finalResult ?? record.final_result ?? record.output ?? record.response;
			const details = { ...record };
			delete details.result; delete details.finalResult; delete details.final_result; delete details.output; delete details.response;
			return { title, status, result: result == null ? null : typeof result === 'string' ? result : safeJsonStringify(result), details: Object.keys(details).length > 0 ? details : null };
		});
	}
	function openResultsTab(tab: ResultTab): void {
		activeTab = tab;
		if (tab === 'artifacts') requestArtifacts();
		if (tab === 'trace') requestTrace();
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
		if (!agentNames.includes(selectedAgentName)) selectedAgentName = agentNames[0] ?? 'DecomposerV8';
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
		if (executionBootstrapAttempts >= MAX_EXECUTION_BOOTSTRAP_ATTEMPTS) return;
		const timer = window.setTimeout(async () => {
			executionBootstrapAttempts += 1;
			await invalidateAll();
		}, EXECUTION_BOOTSTRAP_INTERVAL_MS);
		return () => { window.clearTimeout(timer); };
	});
	$effect(() => {
		if (!form) return;
		const incoming = form as {
			action?: string; status?: string; dagId?: string | null; executionId?: string | null;
			clarificationQuery?: string | null; artifacts?: ArtifactView[]; payload?: Record<string, unknown>; error?: string;
		};
		const key = `${incoming.action ?? 'none'}:${incoming.status ?? 'none'}:${incoming.dagId ?? ''}:${incoming.executionId ?? ''}:${incoming.error ?? ''}`;
		if (lastHandledFormKey === key) return;
		lastHandledFormKey = key;
		if (incoming.error) {
			isSubmittingTask = false; isSubmittingClarification = false; isLoadingArtifacts = false; isLoadingTrace = false;
			formError = incoming.error;
			toastStore.addToast({ variant: 'error', title: incoming.error });
			return;
		}
		if (incoming.action === 'createExecute' || incoming.action === 'resumeClarification') {
			isSubmittingTask = false; isSubmittingClarification = false; formError = null;
			if (incoming.action === 'createExecute') clearDraft();
			if (incoming.dagId) {
				currentDagId = incoming.dagId;
				goto(`/wb1?dagId=${encodeURIComponent(incoming.dagId)}`, { replaceState: true, noScroll: true, keepFocus: true });
			}
			clarificationQuery = incoming.clarificationQuery ?? null;
			if (incoming.executionId) {
				streamExecutionId = incoming.executionId;
				activeTab = 'synthesis';
				executionBootstrapAttempts = 0;
			} else if (incoming.dagId && !incoming.clarificationQuery) {
				void invalidateAll();
			}
			if (incoming.status === 'success' && !incoming.executionId) invalidateAll();
			toastStore.addToast({ variant: 'success', title: incoming.action === 'resumeClarification' ? 'Clarification submitted' : 'Task submitted' });
		}
		if (incoming.action === 'viewArtifacts' && incoming.executionId) {
			artifactsByExecution = { ...artifactsByExecution, [incoming.executionId]: incoming.artifacts ?? [] };
			isLoadingArtifacts = false;
		}
		if (incoming.action === 'viewTrace' && incoming.executionId) {
			const parsed = incoming.payload ? parseTraceSteps(incoming.payload) : [];
			traceByExecution = { ...traceByExecution, [incoming.executionId]: parsed };
			isLoadingTrace = false;
		}
	});

	$effect(() => {
		if (typeof window === 'undefined') return;
		if (!streamExecutionId) {
			streamStatus = 'idle'; streamEvents = [];
			if (streamAbort) { streamAbort.abort(); streamAbort = null; }
			return;
		}
		if (streamAbort) { streamAbort.abort(); streamAbort = null; }
		const controller = new AbortController();
		streamAbort = controller;
		streamStatus = 'connecting';
		streamEvents = [];
		const url = `/api/v2/executions/${streamExecutionId}/events`;
		(async () => {
			let streamAttempt = 0;
			while (!controller.signal.aborted) {
				try {
					const response = await fetch(url, { signal: controller.signal });
					if (!response.ok || !response.body) {
						const retryable = shouldRetryStreamStatus(response.status);
						if (retryable && streamAttempt < MAX_STREAM_RETRY_ATTEMPTS) { streamAttempt += 1; streamStatus = 'connecting'; await waitForRetry(STREAM_RETRY_DELAY_MS, controller.signal); continue; }
						if (retryable) { streamStatus = 'closed'; await invalidateAll(); return; }
						streamStatus = 'error'; streamExecutionId = null; await invalidateAll(); return;
					}
					streamStatus = 'open'; streamAttempt = 0;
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
							try { formatted = JSON.stringify(JSON.parse(event.data), null, 2); } catch { formatted = event.data; }
							streamEvents = [{ id: streamEvents.length + 1, timestamp: new Date().toLocaleTimeString(), type: event.type, data: formatted }, ...streamEvents].slice(0, 50);
						}
					}
					streamStatus = 'closed'; await invalidateAll(); return;
				} catch (err) {
					if (err instanceof DOMException && err.name === 'AbortError') { streamStatus = 'closed'; return; }
					if (streamAttempt < MAX_STREAM_RETRY_ATTEMPTS) { streamAttempt += 1; streamStatus = 'connecting'; await waitForRetry(STREAM_RETRY_DELAY_MS, controller.signal); continue; }
					streamStatus = 'closed'; await invalidateAll(); return;
				}
			}
		})();
		return () => { controller.abort(); if (streamAbort === controller) streamAbort = null; };
	});
</script>

<svelte:head>
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
</svelte:head>

<style>
	.wb1-root {
		font-family: 'DM Sans', sans-serif;
		min-height: 100vh;
		background: linear-gradient(135deg, #0a0a0f 0%, #0f1018 50%, #0a0a0f 100%);
		color: #e2e8f0;
	}
	.wb1-mono { font-family: 'JetBrains Mono', monospace; }
	.wb1-header {
		border-bottom: 1px solid rgba(99, 102, 241, 0.15);
		background: rgba(15, 16, 24, 0.95);
		backdrop-filter: blur(12px);
		position: sticky;
		top: 0;
		z-index: 40;
	}
	.wb1-status-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		display: inline-block;
	}
	.wb1-status-dot.pulse {
		animation: wb1-pulse 1.5s ease-in-out infinite;
	}
	@keyframes wb1-pulse {
		0%, 100% { opacity: 1; }
		50% { opacity: 0.3; }
	}
	.wb1-command-bar {
		background: rgba(15, 16, 24, 0.8);
		border: 1px solid rgba(99, 102, 241, 0.12);
		border-radius: 12px;
		transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
	}
	.wb1-command-bar:focus-within {
		border-color: rgba(99, 102, 241, 0.4);
		box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.08);
	}
	.wb1-panel {
		background: rgba(15, 16, 24, 0.6);
		border: 1px solid rgba(99, 102, 241, 0.1);
		border-radius: 12px;
		backdrop-filter: blur(8px);
	}
	.wb1-panel-header {
		padding: 10px 16px;
		border-bottom: 1px solid rgba(99, 102, 241, 0.1);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}
	.wb1-event-row {
		border-bottom: 1px solid rgba(99, 102, 241, 0.06);
		padding: 8px 16px;
		transition: background 0.15s;
	}
	.wb1-event-row:hover {
		background: rgba(99, 102, 241, 0.04);
	}
	.wb1-tab-btn {
		padding: 6px 14px;
		border-radius: 8px;
		font-size: 0.75rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		transition: all 0.2s;
		border: 1px solid transparent;
		background: transparent;
		color: #94a3b8;
		cursor: pointer;
	}
	.wb1-tab-btn:hover { color: #e2e8f0; }
	.wb1-tab-btn.active {
		background: rgba(99, 102, 241, 0.15);
		color: #818cf8;
		border-color: rgba(99, 102, 241, 0.3);
	}
	.wb1-btn-primary {
		background: linear-gradient(135deg, #6366f1, #4f46e5);
		color: #fff;
		border: none;
		border-radius: 8px;
		padding: 8px 18px;
		font-weight: 600;
		font-size: 0.8rem;
		cursor: pointer;
		transition: all 0.2s;
		letter-spacing: 0.03em;
	}
	.wb1-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(99, 102, 241, 0.3); }
	.wb1-btn-primary:disabled { opacity: 0.4; cursor: not-allowed; transform: none; }
	.wb1-btn-ghost {
		background: transparent;
		color: #94a3b8;
		border: 1px solid rgba(148, 163, 184, 0.2);
		border-radius: 8px;
		padding: 6px 12px;
		font-size: 0.75rem;
		cursor: pointer;
		transition: all 0.2s;
	}
	.wb1-btn-ghost:hover { color: #e2e8f0; border-color: rgba(148, 163, 184, 0.4); }
	.wb1-input {
		background: rgba(30, 31, 48, 0.6);
		border: 1px solid rgba(99, 102, 241, 0.12);
		color: #e2e8f0;
		border-radius: 8px;
		padding: 8px 12px;
		font-size: 0.85rem;
		width: 100%;
		transition: border-color 0.2s;
	}
	.wb1-input:focus { outline: none; border-color: rgba(99, 102, 241, 0.4); }
	.wb1-input::placeholder { color: #475569; }
	.wb1-textarea {
		background: rgba(30, 31, 48, 0.6);
		border: 1px solid rgba(99, 102, 241, 0.12);
		color: #e2e8f0;
		border-radius: 8px;
		padding: 10px 14px;
		font-size: 0.85rem;
		width: 100%;
		resize: none;
		transition: border-color 0.2s;
		font-family: 'DM Sans', sans-serif;
	}
	.wb1-textarea:focus { outline: none; border-color: rgba(99, 102, 241, 0.4); }
	.wb1-textarea::placeholder { color: #475569; }
	.wb1-clarification-box {
		background: rgba(99, 102, 241, 0.06);
		border: 1px solid rgba(99, 102, 241, 0.25);
		border-radius: 10px;
		padding: 14px;
	}
	.wb1-stat {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.wb1-stat-label {
		font-size: 0.65rem;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		color: #64748b;
	}
	.wb1-stat-value {
		font-size: 0.8rem;
		color: #e2e8f0;
		font-weight: 500;
	}
	.wb1-file-chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		background: rgba(99, 102, 241, 0.1);
		border: 1px solid rgba(99, 102, 241, 0.2);
		border-radius: 6px;
		padding: 3px 8px;
		font-size: 0.7rem;
		color: #818cf8;
	}
	.wb1-artifact-card {
		background: rgba(30, 31, 48, 0.5);
		border: 1px solid rgba(99, 102, 241, 0.1);
		border-radius: 10px;
		overflow: hidden;
	}
	.wb1-artifact-header {
		padding: 8px 12px;
		border-bottom: 1px solid rgba(99, 102, 241, 0.08);
		font-size: 0.7rem;
		color: #818cf8;
	}
	.wb1-gutter {
		width: 4px;
		background: rgba(99, 102, 241, 0.08);
		cursor: col-resize;
		transition: background 0.2s;
		flex-shrink: 0;
	}
	.wb1-gutter:hover { background: rgba(99, 102, 241, 0.25); }
	.wb1-prose :global(h1), .wb1-prose :global(h2), .wb1-prose :global(h3) {
		color: #e2e8f0;
		margin-top: 1em;
		margin-bottom: 0.5em;
	}
	.wb1-prose :global(p) { margin: 0.5em 0; line-height: 1.65; }
	.wb1-prose :global(pre) {
		background: rgba(30, 31, 48, 0.8);
		border-radius: 8px;
		padding: 12px;
		overflow-x: auto;
		font-size: 0.8rem;
	}
	.wb1-prose :global(code) {
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.85em;
	}
	.wb1-prose :global(a) { color: #818cf8; }
	.wb1-prose :global(ul), .wb1-prose :global(ol) { padding-left: 1.5em; }
	.wb1-prose :global(li) { margin: 0.25em 0; }
</style>

<div class="wb1-root">
	<!-- Header bar -->
	<div class="wb1-header">
		<div class="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-2.5">
			<div class="flex items-center gap-3">
				<h1 class="text-base font-bold tracking-tight" style="color: #818cf8;">
					<span class="wb1-mono">⌘</span> Command Center
				</h1>
				<div class="flex items-center gap-1.5">
					<span
						class="wb1-status-dot"
						class:pulse={streamIndicator.pulse}
						style="background-color: {streamIndicator.color};"
					></span>
					<span class="wb1-mono text-[0.65rem] font-semibold tracking-widest" style="color: {streamIndicator.color};">
						{streamIndicator.label}
					</span>
				</div>
			</div>
			<div class="flex items-center gap-3">
				{#if latestExecution}
					<div class="hidden items-center gap-4 sm:flex">
						<div class="wb1-stat">
							<span class="wb1-stat-label">Duration</span>
							<span class="wb1-stat-value wb1-mono">{formatDuration(latestExecution.durationMs)}</span>
						</div>
						<div class="wb1-stat">
							<span class="wb1-stat-label">Cost</span>
							<span class="wb1-stat-value wb1-mono">{formatCost(latestExecution.totalCostUsd)}</span>
						</div>
						<div class="wb1-stat">
							<span class="wb1-stat-label">Tokens</span>
							<span class="wb1-stat-value wb1-mono">{getTokenCount(latestExecution)}</span>
						</div>
					</div>
				{/if}
				<button class="wb1-btn-ghost" onclick={() => { commandBarExpanded = !commandBarExpanded; }}>
					{commandBarExpanded ? '▲ Collapse' : '▼ Expand'}
				</button>
				<a href="/plans" class="wb1-btn-ghost">Plans →</a>
			</div>
		</div>
	</div>

	<!-- Command Bar (collapsible) -->
	{#if commandBarExpanded}
		<div class="mx-auto max-w-[1600px] px-4 py-3">
			{#if pageError}
				<div class="mb-3 rounded-lg px-4 py-2 text-sm" style="background: rgba(239,68,68,0.1); color: #f87171; border: 1px solid rgba(239,68,68,0.2);">
					{pageError}
				</div>
			{/if}

			<div class="wb1-command-bar p-4">
				{#if isClarificationMode}
					<div class="space-y-3">
						<div class="flex items-center gap-2">
							<span class="wb1-mono text-xs font-bold tracking-widest" style="color: #eab308;">CLARIFICATION</span>
						</div>
						<div class="wb1-clarification-box">
							<p class="text-sm" style="color: #c7d2fe;">{clarificationQuery}</p>
						</div>
						{#if clarificationGoalText}
							<div class="wb1-mono rounded-lg p-3 text-xs" style="background: rgba(30,31,48,0.5); color: #94a3b8;">
								{clarificationGoalText}
							</div>
						{/if}
						<form
							method="POST"
							action="?/resumeClarification"
							use:enhance={() => {
								isSubmittingClarification = true;
								formError = null;
								return async ({ update }) => { await update({ reset: false }); isSubmittingClarification = false; };
							}}
							class="flex gap-3"
						>
							<input type="hidden" name="dagId" value={currentDagId ?? ''} />
							<textarea
								name="userResponse"
								rows="2"
								bind:value={clarificationResponse}
								placeholder="Your response..."
								class="wb1-textarea flex-1"
							></textarea>
							<button
								type="submit"
								class="wb1-btn-primary self-end"
								disabled={isSubmittingClarification || !clarificationResponse.trim()}
							>
								{isSubmittingClarification ? '...' : 'Reply'}
							</button>
						</form>
					</div>
				{:else}
					<form
						method="POST"
						action="?/createExecute"
						use:enhance={({ formData, cancel }) => {
							isSubmittingTask = true; formError = null;
							formData.delete('attachments');
							for (const file of selectedFiles) formData.append('attachments', file);
							const cronInput = localCronSchedule.trim();
							if (cronInput) {
								const converted = convertLocalCronToUtcForSubmission(cronInput, localUtcOffsetMinutes);
								if (!converted.cronScheduleUtc || converted.error) {
									cancel(); isSubmittingTask = false; showScheduleInput = true;
									formError = converted.error ?? 'Unable to convert cron schedule.';
									toastStore.addToast({ variant: 'error', title: formError });
									return;
								}
								formData.set('cronSchedule', converted.cronScheduleUtc);
								formData.set('scheduleActive', 'true');
							}
							return async ({ update }) => { await update({ reset: false }); isSubmittingTask = false; };
						}}
						class="space-y-3"
					>
						<input type="hidden" name="agentName" value={selectedAgentName} />

						<div class="flex items-start gap-3">
							<textarea
								name="goalText"
								bind:value={goalText}
								rows="3"
								placeholder="Describe your task... (Ctrl+Enter to submit)"
								class="wb1-textarea flex-1"
							></textarea>
							<div class="flex flex-col gap-2 self-stretch justify-between">
								<button
									type="submit"
									class="wb1-btn-primary h-full min-h-[40px]"
									disabled={isSubmittingTask || !goalText.trim()}
								>
									{isSubmittingTask ? '⏳' : '▶ Run'}
								</button>
							</div>
						</div>

						{#if formError}
							<div class="rounded-lg px-3 py-2 text-xs" style="background: rgba(239,68,68,0.1); color: #f87171;">
								{formError}
							</div>
						{/if}

						<div class="flex flex-wrap items-center gap-2">
							{#if agentNames.length > 1}
								<select bind:value={selectedAgentName} class="wb1-input" style="width: auto; padding: 5px 10px; font-size: 0.75rem;">
									{#each agentNames as agentName}
										<option value={agentName}>{agentName}</option>
									{/each}
								</select>
							{/if}

							<button type="button" class="wb1-btn-ghost" onclick={openFilePicker}>
								📎 Attach
							</button>
							<button type="button" class="wb1-btn-ghost" onclick={() => { showScheduleInput = !showScheduleInput; }}>
								🕐 Cron
							</button>
							<button type="button" class="wb1-btn-ghost" onclick={() => { showAdvanced = !showAdvanced; }}>
								⚙ Options
							</button>
							<button type="button" class="wb1-btn-ghost" onclick={clearDraft}>
								✕ Clear
							</button>

							{#each selectedFiles as file, index}
								<span class="wb1-file-chip">
									{file.name}
									<button type="button" onclick={() => removeFile(index)} style="color: #94a3b8; cursor: pointer; background: none; border: none; padding: 0;">✕</button>
								</span>
							{/each}
						</div>

						{#if showAdvanced}
							<div class="flex gap-2">
								<input name="provider" bind:value={provider} placeholder="Provider" class="wb1-input" style="max-width: 200px;" />
								<input name="model" bind:value={model} placeholder="Model" class="wb1-input" style="max-width: 200px;" />
							</div>
						{/if}

						{#if showScheduleInput}
							<div class="flex items-center gap-2">
								<input type="text" bind:value={localCronSchedule} placeholder="30 9 * * 1-5" class="wb1-input wb1-mono" style="max-width: 250px;" />
								<span class="text-xs" style="color: #64748b;">in {localTimeZone}</span>
							</div>
						{/if}

						<input bind:this={fileInput} type="file" accept="text/*,image/*,.pdf,application/pdf" multiple class="hidden" onchange={handleFileSelection} />
						<p class="text-[0.65rem]" style="color: #475569;">Max {MAX_FILES} files · text, image, PDF</p>
					</form>
				{/if}
			</div>
		</div>
	{/if}

	<!-- Main split view -->
	<div class="mx-auto flex max-w-[1600px] gap-1 px-4 pb-6" style="height: calc(100vh - {commandBarExpanded ? (isClarificationMode ? '280px' : '200px') : '52px'});">
		<!-- Left: Live Events -->
		<div class="wb1-panel flex min-w-0 flex-1 flex-col">
			<div class="wb1-panel-header">
				<div class="flex items-center gap-2">
					<span class="wb1-mono text-[0.7rem] font-bold tracking-widest" style="color: #818cf8;">EVENTS</span>
					{#if streamExecutionId}
						<span class="wb1-mono text-[0.6rem]" style="color: #475569;">{streamExecutionId}</span>
					{/if}
				</div>
				<span class="wb1-mono text-[0.65rem]" style="color: #64748b;">{streamEvents.length} events</span>
			</div>
			<div class="flex-1 overflow-y-auto">
				{#if hasStream}
					{#if streamEvents.length === 0}
						<div class="flex h-full items-center justify-center">
							<p class="wb1-mono text-xs" style="color: #475569;">Awaiting events...</p>
						</div>
					{:else}
						{#each streamEvents as event}
							<div class="wb1-event-row">
								<div class="mb-1 flex items-center justify-between">
									<span class="wb1-mono text-[0.6rem]" style="color: #64748b;">{event.timestamp}</span>
									<span class="wb1-mono rounded px-1.5 py-0.5 text-[0.6rem] font-bold uppercase" style="background: rgba(99,102,241,0.1); color: #818cf8;">{event.type}</span>
								</div>
								<pre class="wb1-mono overflow-x-auto text-[0.7rem] leading-relaxed" style="color: #cbd5e1;">{event.data}</pre>
							</div>
						{/each}
					{/if}
				{:else}
					<div class="flex h-full items-center justify-center">
						<div class="text-center">
							<p class="wb1-mono text-sm" style="color: #334155;">No active stream</p>
							<p class="mt-1 text-xs" style="color: #1e293b;">Submit a task to start</p>
						</div>
					</div>
				{/if}
			</div>
		</div>

		<!-- Gutter -->
		<div class="wb1-gutter"></div>

		<!-- Right: Results -->
		<div class="wb1-panel flex min-w-0 flex-1 flex-col">
			<div class="wb1-panel-header">
				<div class="flex items-center gap-2">
					{#if latestExecution}
						{@const badge = getExecutionBadge(latestExecution.status)}
						<span class="rounded-md px-2 py-0.5 text-[0.65rem] font-bold uppercase" style="background: {badge.bg}; color: {badge.text};">
							{latestExecution.status ?? 'unknown'}
						</span>
						<span class="text-[0.65rem]" style="color: #64748b;">
							{formatDate(latestExecution.startedAt)}
						</span>
					{:else}
						<span class="wb1-mono text-[0.7rem] font-bold tracking-widest" style="color: #818cf8;">RESULTS</span>
					{/if}
				</div>
				{#if currentDagId}
					<a href="/runs/{currentDagId}" class="wb1-mono text-[0.65rem]" style="color: #818cf8;">Run history →</a>
				{/if}
			</div>

			{#if latestExecution}
				<div class="flex items-center gap-1 border-b px-3 py-2" style="border-color: rgba(99,102,241,0.1);">
					<button type="button" class="wb1-tab-btn" class:active={activeTab === 'synthesis'} onclick={() => openResultsTab('synthesis')}>
						Synthesis
					</button>
					<button type="button" class="wb1-tab-btn" class:active={activeTab === 'artifacts'} onclick={() => openResultsTab('artifacts')}>
						Artifacts
					</button>
					<button type="button" class="wb1-tab-btn" class:active={activeTab === 'trace'} onclick={() => openResultsTab('trace')}>
						Trace
					</button>
				</div>
			{/if}

			<div class="flex-1 overflow-y-auto p-4">
				{#if latestExecution}
					{#if activeTab === 'synthesis'}
						<div class="wb1-prose text-sm">
							{@html resultHtml}
						</div>
						<div class="mt-4 flex justify-end">
							<CopyDownloadActions text={resultMarkdown} html={resultHtml} title="Result" />
						</div>
					{/if}

					{#if activeTab === 'artifacts'}
						{#if isLoadingArtifacts}
							<p class="wb1-mono text-xs" style="color: #475569;">Loading artifacts...</p>
						{:else if currentArtifacts.length === 0}
							<p class="wb1-mono text-xs" style="color: #334155;">No artifacts found.</p>
						{:else}
							<div class="space-y-3">
								{#each currentArtifacts as artifact}
									<div class="wb1-artifact-card">
										<div class="wb1-artifact-header wb1-mono">{artifact.path}</div>
										{#if artifact.content}
											<pre class="wb1-mono max-h-64 overflow-auto p-3 text-[0.7rem]" style="color: #cbd5e1;">{artifact.content}</pre>
										{:else}
											<p class="p-3 text-xs" style="color: #475569;">Content unavailable</p>
										{/if}
									</div>
								{/each}
							</div>
						{/if}
					{/if}

					{#if activeTab === 'trace'}
						{#if isLoadingTrace}
							<p class="wb1-mono text-xs" style="color: #475569;">Loading trace...</p>
						{:else if currentTrace.length === 0}
							<p class="wb1-mono text-xs" style="color: #334155;">No trace steps.</p>
						{:else}
							<div class="space-y-2">
								{#each currentTrace as step}
									<div class="rounded-lg p-3" style="background: rgba(30,31,48,0.5); border: 1px solid rgba(99,102,241,0.08);">
										<div class="mb-1 flex items-center justify-between">
											<span class="text-sm font-medium" style="color: #e2e8f0;">{step.title}</span>
											{#if step.status}
												{@const sBadge = getExecutionBadge(step.status)}
												<span class="rounded px-2 py-0.5 text-[0.6rem] font-bold uppercase" style="background: {sBadge.bg}; color: {sBadge.text};">{step.status}</span>
											{/if}
										</div>
										{#if step.result}
											<pre class="wb1-mono mt-1 max-h-40 overflow-auto text-[0.7rem]" style="color: #94a3b8;">{step.result}</pre>
										{/if}
										{#if step.details}
											<details class="mt-2">
												<summary class="wb1-mono cursor-pointer text-[0.65rem]" style="color: #475569;">details</summary>
												<pre class="wb1-mono mt-1 max-h-32 overflow-auto text-[0.65rem]" style="color: #475569;">{safeJsonStringify(step.details)}</pre>
											</details>
										{/if}
									</div>
								{/each}
							</div>
						{/if}
					{/if}
				{:else}
					<div class="flex h-full items-center justify-center">
						<div class="text-center">
							<p class="wb1-mono text-sm" style="color: #334155;">No results yet</p>
							<p class="mt-1 text-xs" style="color: #1e293b;">Results appear here after execution</p>
						</div>
					</div>
				{/if}
			</div>
		</div>
	</div>

	<!-- Hidden forms -->
	<form method="POST" action="?/viewArtifacts" bind:this={artifactForm} use:enhance={() => { isLoadingArtifacts = true; return async ({ update }) => { await update({ reset: false }); }; }} class="hidden">
		<input type="hidden" name="executionId" value={latestExecution?.id ?? ''} />
	</form>
	<form method="POST" action="?/viewTrace" bind:this={traceForm} use:enhance={() => { isLoadingTrace = true; return async ({ update }) => { await update({ reset: false }); }; }} class="hidden">
		<input type="hidden" name="executionId" value={latestExecution?.id ?? ''} />
	</form>
</div>
