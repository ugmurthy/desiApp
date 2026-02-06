# AGENTS.md — desiApp

## Commands
- **Dev server:** `pnpm dev`
- **Build:** `pnpm build`
- **Typecheck:** `pnpm check`
- No test framework is configured.

## Architecture
SvelteKit 2 app (Svelte 5) with Tailwind CSS v4, using `adapter-auto`. Blog posts are markdown files in `static/blog/`, parsed with `gray-matter` and rendered with `marked` + `shiki` syntax highlighting (server-side via `$lib/server/highlight.ts`). Mermaid diagrams supported client-side.

- `src/routes/` — Pages: home, about, contact, blog (with `[slug]` dynamic route)
- `src/lib/components/` — Reusable UI components, barrel-exported from `index.ts`
- `src/lib/server/` — Server-only utilities (code highlighting)
- `src/lib/stores/` — Svelte stores (toast notifications)
- `static/` — Static assets and blog markdown files

## Code Style
- TypeScript with strict mode; use `interface` for data shapes, explicit types on exports
- Svelte 5 runes syntax (`$state`, `$derived`, `$effect`, `$props`)
- Tailwind utility classes for styling; use CSS custom properties from `app.css` (`--color-*`, `--spacing-*`)
- Dark mode via `.dark` class; respect `@custom-variant dark`
- Import components from `$lib/components` barrel; use `$lib` alias for all lib imports
- Use `node:` prefix for Node.js built-in imports (e.g., `node:fs`, `node:path`)
- Tabs for indentation, single quotes, no semicolons omission (use semicolons)
