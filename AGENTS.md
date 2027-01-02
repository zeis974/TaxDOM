# TaxDOM — Agent Instructions

## Commands

```bash
# Infrastructure (required before API)
pnpm dev:db                                    # Postgres only, does not start Redis
docker compose -f compose.dev.yml up -d redis  # tax cache, LIMITER_STORE=redis, API tests

# Tests: only the API has a suite (Japa). Needs Postgres + Redis, and a test database created once:
docker exec taxdom_db createdb -U postgres taxdom_test
pnpm --filter @taxdom/api test
node ace test --files tests/unit/cloudflare.spec.ts  # from apps/api; or `unit` / `functional`, `--tests "<title>"`

# From apps/api
node ace db:migrate               # apply pending migrations; needs an empty or already migrated database
node ace db:seed                  # fill the empty tables from the committed reference data and catalogue
node ace rita:sync [--chapter N]  # import HS nomenclatures from the committed XML in tools/data/rita/xml

# From the root
python3 tools/build_product_index.py  # rebuild the product index; the first run downloads ~210 MB
```

Only commands with a non-obvious prerequisite or side effect belong here; the rest is in each `package.json`. If you rename or remove one listed in this file, update it in the same commit.

## Key gotchas

- **`@taxdom/ui` is a Panda CSS preset plus shared icons (`@taxdom/ui/icons`) and hooks (`@taxdom/ui/hooks`), not a full component library.** Apps consume `baseConfig` from `@taxdom/ui/preset` (it sets `presets: [taxdomPreset]` and `importMap: "@/panda"`); an app config only adds `globalCss` or overrides `hash` (blog), never the preset itself.
- **`styled-system/` is gitignored** in every frontend. `panda codegen` runs on `pnpm prepare`; if imports from `@/panda` fail, run `pnpm install` or `pnpm prepare` in the app.
- **Drizzle migrations are committed** (`apps/api/database/migrations`). After changing `schema.ts`, run `drizzle-kit generate` from `apps/api` and commit the result: the API suite builds its database from the migrations. `drizzle-kit push` skips them and drops every table and column missing from the current branch's schema: don't run it on a database you want to keep.
- **Reference data is committed too** (`apps/api/database/seeds`). `db:seed` only fills empty tables, so it never overwrites dashboard edits. The catalogue (`catalogue_categories.json`) is added when there is no category nor product; `node ace catalogue:categories` applies it to a catalogue that has some, overwriting the products of the same name. A table with any row is skipped whole: seed a new database before `rita:sync`. After importing new rates or changing the columns of a reference table, run `db:export` and commit the files.
- **The product index is generated** (`apps/api/database/seeds/product_index.jsonl.gz`): 52,000 product names (everyday, official and English) with their HS prefixes, used when the catalogue does not recognise a search. Fix a name in `tools/data/product_index/`, never in the file, and don't add catalogue names to it: they measure its accuracy. See the README there. Names confirmed through the admin API (`/v1/admin/product-searches`) are read from the `product_searches` table, win over the file and are not part of `db:export`.
- **`database/auth-schema.ts` is auto-generated** by Better Auth CLI. The `db:generate` script runs both `drizzle-kit generate` and `auth generate`. Never edit it by hand.
- **AdonisJS auto-generates `.adonisjs/`** (server indexes + Tuyau client registry) via `init` hooks in `adonisrc.ts`. Do not edit these files. Route files reference controllers through `#generated/controllers`, so run `node ace codegen` after adding a controller or changing a route.
- **Dashboard is TanStack Start, not a plain SPA.** The `tanstackStart()` Vite plugin generates `routeTree.gen.ts`; route files go in `apps/dashboard/src/routes/`. `pnpm build` emits a Nitro server in `.output/`, served by `pnpm start`. `getRouter()` in `src/router.tsx` builds a fresh `QueryClient` per request, exposes it as router context and wires `@tanstack/react-router-ssr-query`, so data prefetched in route loaders is dehydrated to the client; the `QueryClientProvider` lives in `__root.tsx`.
- **Tuyau** generates a type-safe API client from AdonisJS route definitions. Both `web` and `dashboard` consume it via `@tuyau/core` + `@tuyau/react-query`.
- **Typechecking `web` or `dashboard` also compiles API sources**, pulled in by the Tuyau registry types and checked against the frontend's own `tsconfig.json`. An API change can break them while `pnpm --filter @taxdom/api typecheck` stays green: typecheck all three and compare against `main`, which may already have errors.
- **API routes are split:** `/v1/public/*` (API key middleware) and `/v1/admin/*` (session auth middleware). Route files live in `apps/api/app/routes/{public,admin}/`.
- **This Next.js version differs from your training data.** Before writing code in `apps/web`, read the relevant guide in `apps/web/node_modules/next/dist/docs/` and heed deprecation notices. `agentRules: false` and `experimental.agentUpgrade: false` in `next.config.ts` keep `next dev` from writing `apps/web/AGENTS.md` and `apps/web/CLAUDE.md`: this root file is the only agent instructions file.
- **Some skills are symlinks managed by pnpm.** The Panda and TanStack ones in `.agents/skills` and `.claude/skills` point into `node_modules/.pnpm` and are declared in `pnpm-workspace.yaml` (`permissions`, `skills.dirs`). `pnpm install` creates them and the `.gitignore` next to them: never edit or commit the links.
- **API tests follow the AdonisJS testing guide with Drizzle in place of Lucid.** Specs go in
  `apps/api/tests/{unit,functional}/`; `.env.test` overrides `.env`. Lucid-only helpers
  (`testUtils.db()`, `dbAssertions`) and `@adonisjs/auth` plugins don't apply: the test database
  is rebuilt from the migrations once per run and `truncateDatabase()` from `#tests/helpers/database` resets tables and
  rate limiters in `group.each.setup()`.
- **The API suite drops, rebuilds and truncates the database of `DB_URL`.** An exported `DB_URL`
  wins over `.env.test`, so the helpers refuse any database not ending in `_test`. Run one suite
  at a time per test database: concurrent runs truncate each other and clash on port 3334.
- **CI only typechecks and runs the API tests** (`.github/workflows/ci.yml`: `api`, `web` and `dashboard` typechecks plus a check that the committed `apps/api/.adonisjs` files match `node ace codegen`, and the API suite). Nothing runs lint or builds for you, and there is no root `typecheck` script: Husky's pre-commit only runs `biome format --write` on staged files. Verify with `pnpm --filter @taxdom/<app> typecheck` (the package in `apps/web` is `@taxdom/app`, not `@taxdom/web`) and `biome check <files>`: a repo-wide `pnpm lint` also reports errors unrelated to your change.

## Design system

All tokens live in `packages/ui/theme/`. Before writing or modifying any styles, read `docs/STYLING.md`. `docs/DESIGN.md` is the design spec (colors, typography) checked by `pnpm design:lint`.

## Commits & PRs

Before committing or opening a PR, read `docs/COMMITS.md`. English only, Conventional Commits, one commit per logical change, no commit body.
