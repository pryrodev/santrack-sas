# SANTRACK

SANTRACK is a multi-tenant SaaS platform where businesses use configurable, reusable modules for their operations. Platform administration is separate from workspace business operations.

## Product model

- **Workspaces** hold each business's profile, people, configuration, and data.
- **Business modules** provide reusable domain workflows such as Sales Management, Inventory Management, Customer Management, Purchasing, Finance, Workforce, Loyalty, AI Intelligence, and Business Reporting.
- **Onboarding and workspace configuration** determine which modules are available to a business. Workspace roles control what each user can do inside enabled modules.
- **Platform administration** manages companies, platform access, subscriptions, support, audit activity, and platform settings.

Module availability and user permissions are enforced on the server as well as reflected in the UI.

## Technology

- Next.js 15 App Router, React 19, and TypeScript
- Tailwind CSS 4, shadcn/ui, and ReUI components
- TanStack Query for interactive client-side data and TanStack Table for data grids
- Supabase Auth and PostgreSQL with Row-Level Security
- Chart.js for reporting and visualizations
- Optional Gemini and Anthropic API integrations for AI features

## Repository layout

```text
.
|-- AGENTS.md                  # Repository conventions and architecture
|-- design.md                  # SANTRACK UI rules and shared design tokens
|-- DEPLOY.md                  # Deployment notes
|-- ROADMAP.md                 # Project roadmap
`-- web/
    |-- src/app/               # App Router pages, layouts, route handlers
    |-- src/features/          # Domain-owned APIs, hooks, components, and types
    |-- src/components/        # Shared UI components and ReUI primitives
    |-- src/lib/               # Auth, Supabase, platform services, and utilities
    `-- supabase/migrations/   # Database schema and platform migrations
```

## Local setup

Use Node.js and pnpm. The web application lives in `web/`.

```powershell
cd web
pnpm install
```

Create `web/.env.local` and configure the values for your Supabase project:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GEMINI_API_KEY=
ANTHROPIC_API_KEY=
SANTRACK_SUPER_ADMIN_EMAIL=
```

The Supabase URL and anon key are required for authentication and database access. The service-role key is only for server-side administrative operations; never expose it in browser code. AI keys are optional. Each developer should set `SANTRACK_SUPER_ADMIN_EMAIL` to an existing Auth user in their own Supabase project.

Start the development server:

```powershell
pnpm dev
```

The app runs at `http://localhost:3003`.

## Database

SQL migrations are in `web/supabase/migrations/`. To apply them to a remote project, sign in with the Supabase CLI, link the project, then push:

```powershell
pnpm exec supabase login
pnpm exec supabase link --project-ref <project-ref>
pnpm db:push
```

Your Supabase account needs access to the linked project. `pnpm db:push:dry` previews remote changes, `pnpm db:push:local` pushes to a local Supabase instance, and `pnpm db:status` lists migration state.

After the migrations are applied and the configured Auth user exists, grant that account Super Admin access for this project:

```powershell
pnpm db:seed:platform-admin
```

This command uses the Supabase URL, service-role key, and `SANTRACK_SUPER_ADMIN_EMAIL` from `web/.env.local`. It is safe to rerun. It does not run automatically with migrations, so each developer can use a different Supabase project and admin account.

## Useful commands

Run these from `web/`:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the development server on port 3003 |
| `pnpm build` | Create a production build |
| `pnpm start` | Serve the production build |
| `pnpm test` | Run the Vitest suite |
| `pnpm test:watch` | Run Vitest in watch mode |

## Security and access control

- Supabase sessions are validated by the server and middleware.
- Tenant data is scoped to workspaces and protected with PostgreSQL Row-Level Security.
- Workspace roles and platform-wide roles are separate authorization systems.
- Module entitlements are stored per workspace and checked for direct route and mutation requests.
- Service-role credentials stay on the server.

## UI conventions

Use ReUI components for new and refactored interfaces. Shared layout, color, borders, tables, and status badge rules are documented in [design.md](design.md). Repository architecture and package-manager rules are in [AGENTS.md](AGENTS.md).

## License

SANTRACK is licensed under the MIT License. See [LICENSE](LICENSE).
