# Project memory

## Product intent & audience

- Web app using a Vite + React + TypeScript stack with Tailwind CSS v4 (Vite plugin) and shadcn-style components (imports like `tw-animate-css`, `@/` path alias to shared components/pages).
- Monorepo layout: frontend lives in a `client` workspace, with a separate server file included in the tree.

## Brand personality & voice

- Not yet established; no explicit brand or copy tone decisions observed.

## Visual design & UX direction

- Design system: Tailwind v4 with `tw-animate-css` for animation utilities and shadcn/ui-style component conventions; user-facing design direction has not been specified yet.

## Decisions, constraints & rationale

- Client workspace must load the root `vite.config.ts` explicitly: Vite run from inside `client/` doesn't search upward past the workspace root, so dev/build commands were updated to point at the root config — otherwise the `@` path alias never registers.
- Added missing dependency `tw-animate-css` (imported by CSS but previously uninstalled).
- TypeScript config uses a modern `target` so the server file included in the client type check compiles cleanly.
- Note: keep any future auth credentials in secure storage; never commit tokens, keys, or demo secrets into the repo.

## Open questions & assumptions

- Assumed `@` → root `src` alias is the intended convention (files all resolve through it).
- Unresolved: whether the server/client split will grow (shared types, workspaces scripts) — root config loading may need revisiting if structure changes.
- Audience, product purpose, and branding remain undefined.