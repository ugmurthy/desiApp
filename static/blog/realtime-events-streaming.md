---
title: Real-Time Events Streaming with Fetch API
date: 2026-02-07
author: desiApp
excerpt: How the plan execution page captures real-time SSE events using streaming fetch with a server-side proxy, replacing EventSource for better auth handling.
readTime: 6
---

# Real-Time Events Streaming with Fetch API

## Overview

The plan detail page (`src/routes/plans/[id]/+page.svelte`) displays real-time progress of plan executions by consuming **Server-Sent Events (SSE)** from the backend API. The implementation uses the modern **Fetch API with `ReadableStream`** instead of the browser's `EventSource` API, paired with a **SvelteKit server-side proxy** to handle authentication securely.

## Architecture

```mermaid
flowchart LR
    B["Browser (fetch)"]
    P["SvelteKit Proxy<br/>+server.ts"]
    A["Backend API<br/>:3000"]

    B -- "same-origin<br/>/api/v2/executions/:id/events<br/>(no auth header)" --> P
    P -- "cross-origin<br/>Authorization: Bearer token<br/>(adds auth header)" --> A
    A -- "SSE stream" --> P
    P -- "SSE stream<br/>(passthrough)" --> B
```

### Why not EventSource?

`EventSource` cannot send custom HTTP headers (like `Authorization: Bearer`). The alternatives were:

1. **Token as query parameter** — exposes the token in URLs/logs (insecure).
2. **Streaming fetch via server proxy** — keeps the token server-side, avoids CORS. ✅

## Components

### 1. Server Proxy (`src/routes/api/v2/executions/[id]/events/+server.ts`)

A SvelteKit `GET` endpoint that:

- Reads the `auth_token` from the cookie (set at sign-in).
- Forwards the request to the backend API with an `Authorization: Bearer` header.
- Streams the response body back to the client unchanged.

```typescript
const upstream = await fetch(url, {
  headers: {
    'Authorization': `Bearer ${token}`,
    'Accept': 'text/event-stream',
  },
});

return new Response(upstream.body, {
  headers: {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  },
});
```

Since the browser fetches from the same origin (`/api/v2/...`), there is no CORS preflight.

### 2. Client-Side Streaming (`src/routes/plans/[id]/+page.svelte`)

#### State

| Variable            | Type                                              | Purpose                                    |
|---------------------|---------------------------------------------------|--------------------------------------------|
| `currentExecutionId`| `string \| null`                                  | Set after a successful execute action       |
| `realtimeStatus`    | `'idle' \| 'connecting' \| 'open' \| 'error' \| 'closed'` | Connection lifecycle state          |
| `realtimeEvents`    | `Array<{ id, timestamp, type, data }>`            | Most recent 50 events (newest first)       |
| `abortController`   | `AbortController \| null`                         | Cancels the in-flight fetch                |

#### Lifecycle (Svelte 5 `$effect`)

The `$effect` block reacts to changes in `currentExecutionId`:

1. **`null` → cleanup**: Aborts any active stream, resets status to `idle`, clears events.
2. **Set to an ID → connect**: Aborts any prior stream, creates a new `AbortController`, initiates fetch.
3. **Effect teardown** (returned cleanup function): Aborts the controller on component unmount or re-run.

```mermaid
flowchart TD
    Start(["currentExecutionId changes"])
    IsNull{"value is null?"}
    Abort1["Abort active stream"]
    Reset["status = idle<br/>clear events"]
    AbortPrev["Abort previous stream"]
    NewCtrl["Create new AbortController"]
    Connecting["status = connecting"]
    Fetch["fetch /api/v2/executions/:id/events"]
    ResOk{"res.ok?"}
    ErrStatus["status = error"]
    Open["status = open"]
    ReadLoop["reader.read loop"]
    Decode["Decode chunk via TextDecoder"]
    Parse["parseSSEEvents chunk, buffer"]
    Format["JSON format + prepend to realtimeEvents"]
    Done{"stream done?"}
    Closed["status = closed"]
    Cleanup(["Effect teardown"])
    CleanAbort["Abort controller<br/>status = closed"]

    Start --> IsNull
    IsNull -- "yes" --> Abort1 --> Reset
    IsNull -- "no" --> AbortPrev --> NewCtrl --> Connecting --> Fetch --> ResOk
    ResOk -- "no" --> ErrStatus
    ResOk -- "yes" --> Open --> ReadLoop --> Decode --> Parse --> Format --> Done
    Done -- "no" --> ReadLoop
    Done -- "yes" --> Closed
    Cleanup --> CleanAbort
```

#### SSE Parsing (`parseSSEEvents`)

Since the Fetch API returns raw bytes (not parsed SSE), a manual parser handles the SSE wire format:

- **Buffer management**: Chunks may arrive mid-event. The parser concatenates incoming text with a carry-over buffer, splits on `\n\n` (SSE event boundary), and keeps the last incomplete block as `remaining` for the next chunk.
- **Field parsing**: Each complete block is split into lines. Lines starting with `event:` set the event type (defaults to `message`). Lines starting with `data:` are collected and joined.
- **Output**: An array of `{ type, data }` objects ready for display.

```mermaid
flowchart LR
    Input["Incoming chunk"]
    Concat["Prepend leftover buffer"]
    Split["Split on double newline"]
    Complete["Complete blocks"]
    Remaining["Last incomplete block<br/>(carry to next chunk)"]
    ParseLines["Parse event: and data: lines"]
    Output["Array of parsed events"]

    Input --> Concat --> Split
    Split --> Complete --> ParseLines --> Output
    Split --> Remaining
```

```typescript
function parseSSEEvents(chunk: string, buffer: string): {
  events: { type: string; data: string }[];
  remaining: string;
}
```

#### JSON Formatting

Each event's `data` field is attempted to be parsed as JSON and pretty-printed with `JSON.stringify(parsed, null, 2)`. If parsing fails, the raw string is kept as-is.

#### Event Cap

Only the **50 most recent** events are retained (`slice(0, 50)` after prepending), keeping memory usage bounded.

## Connection State Machine

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> connecting : executionId set
    connecting --> open : response OK
    connecting --> error : response not OK / network failure
    open --> closed : stream ends normally
    open --> error : read error
    open --> closed : AbortController fired
    error --> connecting : executionId changes
    closed --> connecting : executionId changes
    connecting --> closed : AbortController fired
    idle --> idle : executionId cleared
```

## Error Handling

| Scenario                | Result                              |
|-------------------------|-------------------------------------|
| Fetch fails (network)   | `realtimeStatus = 'error'`         |
| Response not OK (4xx/5xx)| `realtimeStatus = 'error'`        |
| Stream ends normally     | `realtimeStatus = 'closed'`       |
| AbortController fired    | `realtimeStatus = 'closed'`       |
| No auth cookie (proxy)   | Returns `401 Unauthorized`        |

## Key Design Decisions

1. **Server proxy over direct fetch** — avoids CORS and keeps tokens out of client-side URLs.
2. **`fetch` + `getReader()` over `EventSource`** — enables `Authorization` header via the proxy and gives fine-grained control over the stream lifecycle.
3. **Manual SSE parser** — necessary because the Fetch API provides raw bytes, not parsed SSE frames. The buffer/remaining pattern handles chunks that split across event boundaries.
4. **`AbortController` for cancellation** — clean teardown when the execution ID changes or the component unmounts, with no dangling connections.
