# Repository instructions

## Product and domain architecture

- The platform is called **SANTRACK**. Use this name in new product-facing copy and keep the platform default branding aligned with it.
- SANTRACK is a multi-tenant platform for businesses. Each business workspace can use the business modules that fit it.
- Build every business capability as a reusable, domain-based module. Examples include Sales Management, Inventory, Purchasing, Finance, Customers, and Workforce.
- A module must define common workflows and data that work across business types. Put business-specific differences behind workspace configuration, extension points, or clearly scoped domain adapters; do not bake one business's workflow into the shared module.
- Keep platform administration domains (companies, platform access, billing, support, and platform settings) separate from workspace business modules and workspace roles.
- Organize new client work under `web/src/features/<domain>/`, with domain-owned API functions, query keys, hooks, components, and types. Keep cross-domain primitives in shared component or library folders only when more than one domain uses them.
- Enforce module availability and permissions on the server. Hiding a module or action in navigation is not an authorization boundary.
- Use `platform_modules` as the code-backed module catalog and `organization_modules` as each workspace's entitlement/configuration. Reuse stable module keys across navigation, route guards, and server actions; never infer module access from a workspace role.
- Treat module configuration as workspace preferences, never as secret storage. Keep server-side module checks in place for direct route and mutation requests.
- Before adding a business-specific assumption, check whether it belongs in reusable domain behavior or should be configurable per workspace.

## Package manager

- Use **pnpm** for all dependency and script commands in this repository.
- Do not use npm or npx. Do not create or update `package-lock.json`.
- The web application is in `web/`; run `pnpm install` from that directory.
- Run web scripts with `pnpm --dir web <script>` from the repository root, or `pnpm <script>` from `web/`.
- For one-off local tools, use `pnpm exec <tool>` from `web/`.
- Keep `pnpm-lock.yaml` in sync with `web/package.json` when dependencies change.

## Application structure

- This is a Next.js App Router application under `web/src/app`.
- Keep server-only data access and authorization on the server. Never expose the Supabase service-role key or client to browser code.
- Use TanStack Query for interactive client-side data, with feature-colocated plain fetchers, typed query-key factories, and thin hooks. Keep server-rendered page reads on the server instead of moving them into the browser solely to use React Query.
- All user-triggered mutations across SANTRACK must give immediate UI feedback. Apply optimistic state with rollback on failure, or show an immediate pending state when the outcome cannot be safely predicted; follow Section 8 of `design.md`.
- Server Actions and API routes must enforce permissions independently of client-side query or UI visibility.
- Workspace roles and platform-wide permissions are separate authorization systems.
- Use ReUI for new and refactored UI, reading the installed component APIs before use. Use its data grid for managed tables and its Dialog/AlertDialog/Sonner components for dialogs, destructive confirms, and toasts.
