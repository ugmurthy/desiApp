# desiApp

Frontend app for the Desi autonomous agent platform, built with SvelteKit 2 (Svelte 5) + Tailwind CSS v4.

## What This Repo Contains

- SvelteKit web app for auth, agent management, plans, workbench, scheduling, runs, profile, costs, and blog pages.
- Server-side integration with a backend API via `@ugm/desiclient`.
- Markdown blog rendering with `marked`, `gray-matter`, and `shiki` syntax highlighting.
- Client-side Mermaid diagram support and KaTeX math rendering.
- Speech-to-text features via Deepgram and Web Speech API.
- Real-time event streaming via `LiveEventsPanel`.

## Prerequisites

- Node.js `20+` (recommended)
- `bun`
- A running Desi backend API (default expected at `http://localhost:3000`)

## Installation

```bash
bun install
```

Create a `.env` file in the repo root and set the values shown in the Environment Variables section.

## Environment Variables

Use this minimal `.env` template:

```env
# Backend API base URL
DESI_API_BASE_URL=http://localhost:3000

# Tenant slug used by backend calls
DESI_TENANT_SLUG=freemium

# Optional: used by plan/workbench actions if no agent name is provided
DEFAULT_AGENT_NAME=DecomposerV9

# Optional: required only for /api/deepgram/token and speech flows
DEEPGRAM_API_KEY=your_deepgram_api_key
```

Notes:

- `DESI_API_BASE_URL` defaults to `http://localhost:3000` if unset.
- `DESI_TENANT_SLUG` defaults to `freemium` if unset.
- `DEEPGRAM_API_KEY` is only required if using speech/deepgram features.

## Run The App

```bash
bun dev
```

App runs on Vite dev server (typically `http://localhost:5173`).

## Useful Commands

```bash
bun dev         # start dev server
bun check       # type-check and Svelte checks
bun check:watch # type-check in watch mode
bun build       # production build
bun preview     # preview production build
```

## Project Structure

```text
src/
  routes/
    about/              About page
    agents/             Agent management
    api/                API endpoints (deepgram, v2)
    blog/               Blog listing and [slug] dynamic route
    contact/            Contact page
    costs/              Usage costs dashboard
    forgot-password/    Forgot-password flow
    plans/              Plan management
    profile/            User profile
    resend-verification/ Resend email verification
    reset-password/     Password reset
    runs/               Agent run history
    sched/              Scheduling (cron-based)
    signin/             Sign-in page
    signout/            Sign-out action
    signup/             Sign-up page
    speech/             Speech input page
    workbench/          Primary workbench
    wb1/, wb3/          Alternate workbench variants
  lib/
    assets/             Static assets (images, icons)
    components/         Reusable Svelte 5 components (barrel-exported via index.ts)
      common/           Shared sub-components
    server/             Server-only utilities
      api.ts            Backend API client setup
      highlight.ts      Shiki code highlighting
      plan-schedule.ts  Plan scheduling helpers
    stores/             Svelte stores (toast notifications)
    utils/              Client utilities (formatters, mermaid, cron, stats, etc.)
    deepgram.ts         Deepgram client helper
static/
  blog/                 Markdown blog content (32 posts)
  robots.txt
```

## Key Dependencies

| Package | Purpose |
|---------|---------|
| `@ugm/desiclient` | Backend API client (npm package) |
| `marked` | Markdown to HTML |
| `gray-matter` | Frontmatter parsing |
| `shiki` | Syntax highlighting |
| `mermaid` | Diagram rendering |
| `katex` | Math formula rendering |
| `isomorphic-dompurify` | HTML sanitisation |
| `cronstrue` | Human-readable cron descriptions |

## Notes

- No test framework is currently configured.
- Keep secrets in local `.env` files and do not commit real API keys.
