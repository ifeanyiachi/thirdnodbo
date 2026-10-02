# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev              # Dev server
pnpm build            # Production build (Vite + Nitro → .output/)
pnpm start            # Run production build (node .output/server/index.mjs)
pnpm typecheck        # tsc --noEmit
pnpm lint             # ESLint
pnpm lint:fix         # ESLint --fix
pnpm db:generate      # Drizzle Kit generate migrations
pnpm db:push          # Push schema to Neon (no migration files)
pnpm db:migrate       # Run migration files
pnpm db:studio        # Drizzle Studio (local DB browser)
```

Requires Node.js >= 22.12.0. Uses **pnpm** (not npm).

## Architecture

**TanStack Start v1** (React 19) with **Nitro** server, deployed to **Vercel**. File-based routing via TanStack Router. This is the **admin panel** for the Thirdnod platform.

### Relationship to the main app

The main user-facing app lives at `C:\Users\M0906\Documents\Projects\mvp\thirdnod`. Both repos share the **same Neon PostgreSQL database**. Schema definitions exist in both repos (must stay in sync). The main repo owns migrations — this repo reads/writes the same tables.

All admin UI pages, admin components, and `admin-*.functions.ts` files belong in **this repo**. Non-admin operations (user-facing wallet, webhooks, shop) belong in the main repo.

### Stack layers

- **Routing/SSR**: TanStack Router + TanStack Start (`src/routes/`)
- **Server logic**: `createServerFn` from `@tanstack/react-start` — type-safe RPC
- **Database**: Drizzle ORM → Neon PostgreSQL (serverless HTTP driver `@neondatabase/serverless`)
- **Auth**: Better Auth with Drizzle adapter, admin role-gated
- **Styling**: Tailwind CSS v4 + shadcn/ui
- **Validation**: Zod v4 (`zod/v4`)

### Path alias

`@/*` → `./src/*` (configured in tsconfig.json, resolved by Vite)

### Route structure

Routes use a **pathless layout route** `_admin.tsx` for admin access control:

- `_admin/` — all admin pages; `beforeLoad` checks `getAdminSession()`, redirects to `/login` if no session or insufficient role
- Login page at `/login`

### Server function pattern

All backend logic uses `createServerFn` in `src/lib/admin-*.functions.ts` files. Uses `.validator()` for input validation (NOT `.inputValidator()` — that's the main repo's pattern).

```typescript
// src/lib/admin-example.functions.ts
export const getThings = createServerFn({ method: 'GET' })
  .validator((input: { search?: string }) => input)
  .handler(async ({ data }) => {
    await requireAdmin()
    return db.select().from(things)
  })
```

### Auth pattern

`requireAdmin()` from `src/lib/auth.functions.ts` validates admin session and role hierarchy:
- Returns `{ userId, role }` on success
- Accepts optional minimum role: `requireAdmin('admin')` (default: `'support_agent'`)
- Role hierarchy: `super_admin > admin > support_agent`

### Database schema

Schema files in `src/lib/db/schema/` mirror the main repo's schema. Barrel export in `index.ts`.

### Key conventions

- Server functions live in `src/lib/admin-<domain>.functions.ts`
- Admin audit logging via `logAdminAction()` from `admin-audit.functions.ts`
- UI components use shadcn/ui patterns in `src/components/ui/`
- Admin-specific components in `src/components/admin/`
- Icons from `lucide-react`
- CSS utility: `cn()` from `src/lib/utils.ts` (clsx + tailwind-merge)

## Rules

- **Never save reports, analyses, or documents as Claude Artifacts.** Always write them as files in the repo (e.g., `.md` files) instead.
- All rules from the main repo's CLAUDE.md apply here too (Think Before Coding, Simplicity First, Surgical Changes, Goal-Driven Execution, Read Before You Write, Checkpoint, Fail Loud).
