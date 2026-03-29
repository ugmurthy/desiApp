# desiApp

Frontend app for the Desi autonomous agent platform, built with SvelteKit + Tailwind CSS.

## What This Repo Contains

- SvelteKit web app for auth, plans, workbench, profile, costs, and blog pages.
- Server-side integration with a backend API via `desiClient`.
- Markdown blog rendering with `marked`, `gray-matter`, and `shiki` syntax highlighting.
- Optional Deepgram token endpoint for speech features.

## Prerequisites

- Node.js `20+` (recommended)
- `pnpm`
- A running Desi backend API (default expected at `http://localhost:3000`)

Important: this repo depends on a local package:

- `desiClient` from `file:../desiBackend/desiClient`

So your local folder layout should look like:

```text
your-workspace/
  desiBackend/
    desiClient/
  desiApp/
```

## Installation

```bash
pnpm install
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
pnpm dev
```

App runs on Vite dev server (typically `http://localhost:5173`).

## Useful Commands

```bash
pnpm dev       # start dev server
pnpm check     # type-check and Svelte checks
pnpm build     # production build
pnpm preview   # preview production build
```

## Project Structure

```text
src/routes/         SvelteKit routes and server actions
src/lib/components/ Reusable UI components
src/lib/server/     Server-only utilities and API client setup
src/lib/stores/     Svelte stores (e.g., toast)
static/blog/        Markdown blog content
```

## Notes

- No test framework is currently configured.
- Keep secrets in local `.env` files and do not commit real API keys.
