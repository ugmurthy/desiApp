# PRD: Plans Management

## Introduction

Add a Plans management section to the desiApp that allows authenticated users to create, view, execute, and manage plans (DAGs) through the desiClient API SDK. The home page transforms into a plans dashboard for logged-in users, providing a chat-like interface for members and an advanced form for admins. Plans are listed with filtering, search, and date controls; clicking a plan shows its details and execution history.

## Goals

- Provide authenticated users a dashboard to manage all their plans
- Enable quick plan creation via a chat-like goal input (members) or full form (admins)
- Support the full plan lifecycle: create, view details, execute, handle clarifications, delete
- Show execution history per plan
- Redirect unauthenticated users to sign-in

## User Stories

### US-001: Redirect unauthenticated users from home to sign-in

**Description:** As an unauthenticated user, when I visit the home page, I am redirected to the sign-in page so that only logged-in users can access the plans dashboard.

**Acceptance Criteria:**
- [ ] If no valid auth token exists, visiting `/` redirects to `/signin`
- [ ] Authenticated users see the plans dashboard at `/`
- [ ] Typecheck passes

---

### US-002: Plans list page as authenticated home

**Description:** As a logged-in user, I want the home page to show my plans so I can quickly see and manage them.

**Acceptance Criteria:**
- [ ] Home page (`/`) displays a paginated list of plans for authenticated users
- [ ] Each plan row shows: title (`dagTitle`), status badge, created date
- [ ] Status badges use distinct colors per status (pending, active, paused, completed, failed, cancelled)
- [ ] Pagination controls appear when `hasMore` is true
- [ ] Loading skeleton shown while fetching
- [ ] Empty state message when no plans exist
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-003: Filter plans by status

**Description:** As a user, I want to filter plans by status so I can focus on specific plan states.

**Acceptance Criteria:**
- [ ] Dropdown/tabs to filter by: All, Pending, Active, Paused, Completed, Failed, Cancelled
- [ ] Selecting a filter re-fetches the list with the `status` query parameter
- [ ] Active filter is visually indicated
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-004: Filter plans by date range

**Description:** As a user, I want to filter plans by creation date so I can find plans from a specific time period.

**Acceptance Criteria:**
- [ ] Date range picker with "From" and "To" date inputs
- [ ] Dates passed as `createdAfter` and `createdBefore` query parameters to `dags.list()`
- [ ] Clearing dates removes the filter
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-005: Search plans by title

**Description:** As a user, I want to search plans by title so I can quickly find a specific plan.

**Acceptance Criteria:**
- [ ] Text input for searching by plan title
- [ ] Search filters the displayed list client-side (since API does not support title search)
- [ ] Search is case-insensitive
- [ ] Clearing search shows full list
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-006: View plan details and execution history

**Description:** As a user, when I click on a plan, I want to see its details and all past executions so I can understand what it does and what has run.

**Acceptance Criteria:**
- [ ] Clicking a plan row navigates to a plan detail page (e.g., `/plans/[id]`)
- [ ] Detail page shows: dagTitle, status, createdAt, updatedAt, metadata
- [ ] Execution history section lists all executions via `dags.executionbyDagId(id)`
- [ ] Each execution shows: id, status
- [ ] Loading state while fetching
- [ ] Back button to return to plans list
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-007: Create a plan (member — chat-like input)

**Description:** As a member user, I want a simple chat-like input to create a plan by typing my goal, so that plan creation is quick and intuitive.

**Acceptance Criteria:**
- [ ] A multiline textarea (chat-style) at the top/bottom of the plans dashboard
- [ ] User types a goal (supports multiline) and clicks Send (or Ctrl/Cmd+Enter)
- [ ] `agentName` defaults to `"DecomposerV8"` (hidden from member UI)
- [ ] Calls `dags.createExecute(body)` with `{ goalText, agentName: "DecomposerV8" }`
- [ ] On `status: "success"`, show success toast and refresh plans list
- [ ] On `status: "clarification_required"`, transition to clarification flow (US-009)
- [ ] Loading indicator while request is in progress
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-008: Create a plan (admin — full form)

**Description:** As an admin user, I want a form with advanced settings to create a plan, so I can configure provider, model, temperature, and other options.

**Acceptance Criteria:**
- [ ] "New Plan" button opens a modal or expanded form
- [ ] Required fields: `goalText`, `agentName` (text input, default `"DecomposerV8"`)
- [ ] Expandable "Advanced Settings" section with: `provider` (dropdown: openai, openrouter, ollama), `model` (text input), `temperature` (number input 0-2), `maxTokens` (number input), `seed` (number input)
- [ ] Two action buttons: "Create Plan" (calls `dags.create()`) and "Create & Execute" (calls `dags.createExecute()`)
- [ ] On `status: "success"`, show success toast and refresh plans list
- [ ] On `status: "clarification_required"`, transition to clarification flow (US-009)
- [ ] Validation: goalText and agentName are required
- [ ] Loading state on buttons while request is in progress
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-009: Handle clarification flow

**Description:** As a user, when a plan creation returns `clarification_required`, I want to see the clarification question and provide my response so that planning can continue.

**Acceptance Criteria:**
- [ ] When `status: "clarification_required"`, display the `clarificationQuery` text prominently
- [ ] Show a text input for the user to type their response
- [ ] Submit calls `dags.resumeClarification(dagId, { userResponse })`
- [ ] If response is again `clarification_required`, repeat the flow
- [ ] If response is `success`, show success toast and refresh plans list
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-010: Execute a plan

**Description:** As a user, I want to execute an existing plan from the plan detail page so I can run it.

**Acceptance Criteria:**
- [ ] "Execute" button on the plan detail page
- [ ] For admin users: optional modal to select `provider` and `model` before executing
- [ ] For member users: executes immediately with no extra options
- [ ] Calls `dags.execute(dagId, body?)` 
- [ ] On success, show toast with execution ID and refresh execution history
- [ ] Loading state on button while request is in progress
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-011: Delete a plan

**Description:** As a user, I want to delete a plan that has no executions so I can clean up unused plans.

**Acceptance Criteria:**
- [ ] Delete button on the plan detail page
- [ ] If executions exist for this plan, delete button is disabled with a tooltip: "Cannot delete a plan with executions"
- [ ] If no executions, clicking delete shows a confirmation dialog
- [ ] On confirm, calls `dags.delete(dagId)` (sends empty body)
- [ ] On success (204), show success toast and navigate back to plans list
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

---

### US-012: Role-based UI differentiation

**Description:** As a user, I see plan creation UI appropriate to my role so that members get simplicity and admins get full control.

**Acceptance Criteria:**
- [ ] User role is available from `auth.getMe()` response (already in layout data as `user.role`)
- [ ] Members (`role !== "admin"`) see chat-like input (US-007)
- [ ] Admins (`role === "admin"`) see the full form with advanced settings (US-008)
- [ ] Admin execute modal shows provider/model options; member execute is one-click
- [ ] Typecheck passes

## Functional Requirements

- FR-1: The home page (`/`) redirects unauthenticated users to `/signin`
- FR-2: Authenticated users see the plans dashboard at `/` with a paginated list from `dags.list()`
- FR-3: Plans list supports filtering by status (dropdown/tabs) and date range (date inputs), using `dags.list({ status, createdAfter, createdBefore, limit, offset })`
- FR-4: Plans list supports client-side title search (case-insensitive filter on `dagTitle`)
- FR-5: Clicking a plan navigates to `/plans/[id]`, which fetches plan details via `dags.getById(id)` and execution history via `dags.executionbyDagId(id)`
- FR-6: Members create plans via multiline chat-like textarea calling `dags.createExecute({ goalText, agentName: "DecomposerV8" })`
- FR-7: Admins create plans via a full form with advanced settings, choosing between `dags.create()` and `dags.createExecute()`
- FR-8: When API returns `status: "clarification_required"`, display `clarificationQuery` and allow user response via `dags.resumeClarification(dagId, { userResponse })`
- FR-9: Execute a plan via `dags.execute(id, body?)` from the plan detail page
- FR-10: Delete a plan via `dags.delete(id)` with empty body; button disabled (with tooltip) when executions exist
- FR-11: All API calls use the existing `createApiClient(token)` from `$lib/server/api.ts`
- FR-12: All API errors display user-friendly toast notifications
- FR-13: Use existing UI components (Button, Card, Modal, Skeleton, Tooltip, Tabs, ToastContainer) from `$lib/components`

## Non-Goals

- No real-time/WebSocket updates for execution status (polling or manual refresh only)
- No editing of plan nodes/edges (only view metadata)
- No scheduling UI (cronSchedule, scheduleActive, timezone) — admin can set these via advanced fields at creation time but there is no dedicated scheduling management page
- No execution detail drilldown (sub-steps, events) — only list executions per plan
- No experiments feature (`dags.createExperiments`)
- No cost/billing integration on the plans pages

## Design Considerations

- Reuse existing `Button`, `Card`, `Modal`, `Skeleton`, `Tooltip`, `Tabs` components
- Follow existing Tailwind + CSS custom properties pattern (`--color-*`, `--shadow-*`)
- Status badges: use colored pill/badges — green (active/completed), yellow (pending/paused), red (failed/cancelled)
- Chat-like input for members: fixed at bottom of dashboard, similar to a message composer
- Admin form: use Modal component (size `lg`) with expandable accordion for advanced settings
- Dark mode support via existing `.dark` class and `--color-*` variables
- Mobile responsive: plans list stacks vertically, filters collapse into a toggleable panel

## Technical Considerations

- All data fetching happens server-side in `+page.server.ts` load functions using `createApiClient(token)`
- Plan creation and mutation actions use SvelteKit form actions or API routes under `src/routes/api/` that proxy to desiClient
- The `user.role` is already available from the root layout load function
- `dags.delete()` must send an empty body `{}` per API requirement
- `dags.executionbyDagId(id)` returns `{ dagId, dagTitle, dagStatus, executions }` where each execution is `{ id, status }` — use this for the detail page to avoid a separate `dags.getById()` call where possible
- Client-side title search filters the already-fetched list; no API endpoint for title search
- Pagination: pass `limit` and `offset` to `dags.list()`; track in URL search params

## Success Metrics

- Authenticated users land on the plans dashboard immediately after login
- Users can create and execute a plan in under 3 interactions (type goal → see result)
- Clarification flow completes without page navigation (inline)
- Delete button correctly prevents deletion when executions exist
- All pages load with skeleton states (no blank screens)

## Open Questions

None — all resolved.
