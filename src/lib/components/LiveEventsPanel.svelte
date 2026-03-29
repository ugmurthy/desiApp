<script lang="ts">
  import { parseSSEEvents } from '$lib/utils/plan-metadata.svelte';

  type StreamStatus = 'idle' | 'connecting' | 'open' | 'closed' | 'error';

  interface StreamEvent {
    id: number;
    timestamp: string;
    type: string;
    data: string;
    summary: string;
  }

  interface Props {
    executionId: string | null;
    showFormatToggle?: boolean;
    onDismiss?: () => void;
    onStreamEnd?: () => void;
  }

  let { executionId, showFormatToggle = false, onDismiss, onStreamEnd }: Props = $props();

  const STREAM_RETRY_DELAY_MS = 1500;
  const MAX_STREAM_RETRY_ATTEMPTS = 6;
  const STREAM_RETRYABLE_HTTP_STATUSES = new Set([404, 409, 425, 429, 502, 503, 504]);

  let streamStatus = $state<StreamStatus>('idle');
  let streamEvents = $state<StreamEvent[]>([]);
  let streamAbort: AbortController | null = null;
  let eventsExpanded = $state(false);
  let eventFormat = $state<'json' | 'text'>('text');

  let hasStream = $derived(streamStatus !== 'idle' || streamEvents.length > 0);

  const statusBadgeColors: Record<string, { bg: string; text: string; label: string }> = {
    idle: { bg: 'rgba(148, 163, 184, 0.1)', text: '#64748b', label: 'Idle' },
    connecting: { bg: 'rgba(234, 179, 8, 0.1)', text: '#ca8a04', label: 'Connecting...' },
    open: { bg: 'rgba(34, 197, 94, 0.1)', text: '#16a34a', label: 'Live' },
    error: { bg: 'rgba(239, 68, 68, 0.1)', text: '#dc2626', label: 'Error' },
    closed: { bg: 'rgba(148, 163, 184, 0.1)', text: '#64748b', label: 'Done' },
  };

  let statusBadge = $derived(statusBadgeColors[streamStatus] ?? statusBadgeColors.idle);

  const TOOL_ICONS: Record<string, string> = {
    writeFile: '📄',
    readFile: '📖',
    inference: '✨',
    webSearch: '🔎',
    fetchURLs: '🌐',
    fetchPage: '🌐',
    readEmail: '📧',
    sendEmail: '✉️',
    default: '🛠️',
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
    return s.length <= max ? s : s.slice(0, max - 1) + '…';
  }

  function extractEventSummary(_sseType: string, raw: string): string {
    let envelope: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'object' && parsed !== null)
        envelope = parsed as Record<string, unknown>;
    } catch {
      /* not JSON */
    }

    const type = (envelope.type as string) ?? _sseType;
    const d = (
      typeof envelope.data === 'object' && envelope.data !== null
        ? envelope.data
        : {}
    ) as Record<string, unknown>;
    const err = (
      typeof envelope.error === 'object' && envelope.error !== null
        ? envelope.error
        : {}
    ) as Record<string, unknown>;
    const icon = TOOL_ICONS[(d.tool as string) ?? ''] ?? TOOL_ICONS.default;
    switch (type) {
      case 'execution:started':
        return `🚀 Execution started (${d.total ?? '?'} tasks)`;
      case 'execution:completed':
        return fitLine(
          `🏁 ${d.status ?? 'done'} — ${d.completedTasks ?? 0} done, ${d.failedTasks ?? 0} failed (${(((d.durationMs as number) ?? 0) / 1000).toFixed(1)}s)`,
        );
      case 'execution:failed':
        return fitLine(
          `💥 Execution failed — ${(err.message as string) ?? ''}`,
        );
      case 'execution:suspended':
        return '⏸️ Execution suspended';
      case 'execution:wave_started':
        return `🌊 Wave ${d.wave ?? '?'} ── ${d.parallel ?? '?'} task${(d.parallel as number) > 1 ? 's' : ''} in parallel`;
      case 'execution:wave_completed':
        return fitLine(
          `🌊 Wave ${d.wave ?? '?'} done ── ${d.completedTasks ?? '?'}/${d.totalTasks ?? '?'} tasks (${(((d.durationMs as number) ?? 0) / 1000).toFixed(1)}s)`,
        );
      case 'execution:task_started': {
        const desc = (d.thought ?? d.description ?? d.tool ?? '') as string;
        return fitLine(`${icon} 🔄 ${d.taskId ?? ''} ${desc}`);
      }
      case 'execution:task_progress': {
        const msg = (d.message ?? '') as string;
        const urlMatch = msg.match(
          /url["']?\s*:\s*["']?(https?:\/\/[^\s"'}\]]+)/i,
        );
        const progressMsg = urlMatch
          ? `Fetching ${extractDomain(urlMatch[1])}`
          : msg;
        return fitLine(`${icon} 🔄 ${d.taskId ?? ''} ${progressMsg}`);
      }
      case 'execution:task_completed':
        return `${icon} ✅ ${d.taskId ?? ''} completed (${(((d.durationMs as number) ?? 0) / 1000).toFixed(1)}s)`;
      case 'execution:task_failed':
        return fitLine(
          `❌ ✘ ${d.taskId ?? ''} failed: ${(err.message as string) ?? ''}`,
        );
      case 'execution:synthesis_started':
        return '🧪 🔄 Synthesising final result…';
      case 'execution:synthesis_completed':
        return `🧪 ✅ Synthesis done (${(((d.durationMs as number) ?? 0) / 1000).toFixed(1)}s)`;
      default: {
        const label = (d.message ?? d.description ?? '') as string;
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

  function handleDismiss() {
    if (streamAbort) {
      streamAbort.abort();
      streamAbort = null;
    }
    streamStatus = 'idle';
    streamEvents = [];
    onDismiss?.();
  }

  $effect(() => {
    if (typeof window === 'undefined') return;
    if (!executionId) {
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
    const url = `/api/v2/executions/${executionId}/events?format=${eventFormat}`;
    (async () => {
      let streamAttempt = 0;
      while (!controller.signal.aborted) {
        try {
          const response = await fetch(url, { signal: controller.signal });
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
              onStreamEnd?.();
              return;
            }
            streamStatus = 'error';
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
              let realType = event.type;
              try {
                const parsed = JSON.parse(event.data);
                formatted = JSON.stringify(parsed, null, 2);
                if (
                  typeof parsed === 'object' &&
                  parsed !== null &&
                  typeof parsed.type === 'string'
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
          streamStatus = 'closed';
          onStreamEnd?.();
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
          onStreamEnd?.();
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

{#if hasStream}
  <div class="lep-card">
    <div class="mb-3 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <p class="text-sm font-semibold">Live Events</p>
        <span class="font-mono text-xs" style="color: var(--color-text-secondary);"
          >{streamEvents.length}</span
        >
        <span
          class="rounded-full px-2 py-0.5 text-[10px] font-medium"
          style="background-color: {statusBadge.bg}; color: {statusBadge.text};"
        >
          {statusBadge.label}
        </span>
        {#if showFormatToggle}
          <select
            class="font-mono rounded border px-1 py-0.5 text-xs"
            style="background: #27272a; border-color: #3f3f46; color: #d4d4d8;"
            bind:value={eventFormat}
          >
            <option value="json">JSON</option>
            <option value="text">Text</option>
          </select>
        {/if}
      </div>
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="lep-icon-btn"
          onclick={() => { eventsExpanded = !eventsExpanded; }}
          aria-label="Toggle events"
        >
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            {#if eventsExpanded}
              <path d="m18 15-6-6-6 6" />
            {:else}
              <path d="m6 9 6 6 6-6" />
            {/if}
          </svg>
        </button>
        {#if onDismiss}
          <button
            type="button"
            class="lep-icon-btn"
            onclick={handleDismiss}
            aria-label="Dismiss events"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        {/if}
      </div>
    </div>
    {#if streamEvents.length === 0}
      <p class="py-2 text-xs italic" style="color: var(--color-text-secondary);">Waiting for events...</p>
    {:else if eventsExpanded}
      <div class="max-h-96 space-y-1 overflow-y-auto">
        {#each streamEvents as event}
          <details class="lep-event-bubble" style="display: block; cursor: pointer;">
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
          <div class="lep-event-bubble">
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
            class="lep-event-bubble"
            style="cursor: pointer; color: var(--color-primary, #6366f1);"
            onclick={() => { eventsExpanded = true; }}
          >
            +{streamEvents.length - 8} more
          </button>
        {/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .lep-card {
    background: var(--color-bg-secondary);
    border: 1px solid var(--color-border);
    border-radius: 16px;
    padding: 20px 24px;
    margin-bottom: 16px;
    transition: box-shadow 0.2s;
    animation: lep-slide-in 0.35s cubic-bezier(0.16, 1, 0.3, 1);
  }
  .lep-card:hover {
    box-shadow: var(--shadow-md);
  }

  @keyframes lep-slide-in {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .lep-event-bubble {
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
  .lep-event-bubble:hover {
    background: var(--color-border);
  }

  .lep-icon-btn {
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
  .lep-icon-btn:hover {
    background: var(--color-bg-secondary);
    color: var(--color-text);
  }
</style>
