---
title: Database migrations
description: Versioned Drizzle migrations for every lasting database, with deletions isolated, approved and applied after the deploy
lastVerified: 2027-01-01
paths:
  - packages/infra-db/src/migrations
  - packages/infra-db/src/migration-history
  - packages/infra-db/src/schema-drift
  - packages/infra-db/drizzle.config.ts
  - .github/workflows/schema-push-reminder.yml
  - apps/documentation/src/content/docs/architecture/data-migration-guide.mdx
---

## What it does

Every schema change is a SQL file that is reviewed in its pull request and applied with
`db:migrate`. Nothing is deleted from a lasting database unless a person wrote down why, and the
deletion waits until no deployed code uses the data. A deploy stops if production lacks an addition.

## How it works

1. Edit the schema in `packages/infra-db/src/schema/` and run `bun run db:generate --name <change>`.
2. Drizzle compares the schema with the last snapshot in `src/migrations/meta/`, not with a
   database, and writes the next numbered SQL file.
3. Tests apply all migrations to an in-memory Postgres and fail when the schema changed without a
   migration, a deletion has no `-- destructive-ok: <reason>`, a file mixes additions and
   deletions, or the files are out of chronological order.
4. Additions are applied to production by hand before merging the
   release pull request, with `bun run db:migrate:ci`.
5. `db:check` runs before the deploy. It fails on missing tables, missing columns and pending
   additions, and only warns about pending deletions.
6. `db:migrate` refuses to run while a deletion is pending. Deletions are applied with
   `db:migrate:deletions` after the deploy that stopped using the data.
7. A database built by `db:push` joins once with `db:baseline`, which records `0000_baseline` as
   applied and touches no application table.

The steps for renaming, moving or removing data are in the
[data migration guide](../../apps/documentation/src/content/docs/architecture/data-migration-guide.mdx).

## Decisions

- **Migrations instead of `db:push` for lasting databases.** Push computes its SQL against the live
  database at the moment it runs, so nobody reviews it. On 2026-12-31 it proposed to drop two
  foreign keys while adding one column. _Rejected:_ push with a manual preview, which depends on
  someone reading it every time. _Reopen when:_ Drizzle can commit and review a push plan.
- **Deletions are separate files, approved per statement and applied after the deploy.** The live
  version selects every column of its schema, so dropping one early breaks it. _Rejected:_ blocking
  deletions completely, because unused columns must go at some point. _Reopen when:_ deploys run
  migrations in separate before and after phases.
- **The shared CI test branch keeps `db:push`.** Pull requests share one Neon branch, and a
  migration history there would mix files from unmerged branches. The in-memory Postgres tests
  the migrations instead. _Rejected:_ resetting the branch for each pull request, which breaks
  parallel runs. _Reopen when:_ each pull request gets its own Neon branch.
- **A person applies migrations to production.** The deploy only reads the database.
  _Rejected for now:_ running `db:migrate` inside the deploy, which would also apply pending
  deletions before the new code is live. _Reopen when:_ a forgotten migration blocks another deploy.

## Gotchas

- Postgres cuts names at 63 characters. Two foreign keys of `rakoi_recurring_bill_entry` have
  longer names in the schema, so `db:push` always wants to recreate them. Migrations do not.
- Drizzle silently skips a migration older than the last one applied. If another migration merged
  first, delete your SQL file, its snapshot and its journal entry, and generate it again.
- `db:migrate:deletions` applies everything pending, additions included.
- `db:check` and `db:baseline` compare table and column names only. They do not notice a different
  type, constraint or index.
- `UPDATE` does not count as a deletion, because copying data needs it. Review its `WHERE` by hand.
- `db:push` refuses to run on a database that has a migration history.
