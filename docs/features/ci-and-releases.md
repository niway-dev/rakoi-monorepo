---
title: CI and releases
description: Fast checks on every pull request, full checks on the release pull request, and production deployed only from a release tag
lastVerified: 2027-01-01
paths:
  - .github/workflows/pr-validation.yml
  - .github/workflows/fast-checks.yml
  - .github/workflows/full-checks.yml
  - .github/workflows/release-please.yml
  - .github/workflows/deploy-production.yml
  - .github/workflows/reset-test-db.yml
  - release-please-config.json
  - .release-please-manifest.json
---

## What it does

`main` is the current state of the code. Production is a release tag. Merging a pull request to
`main` deploys nothing; merging the release pull request deploys the web app and the API.

## How it works

| Moment                            | Fast checks | Full checks         | Deploy |
| --------------------------------- | ----------- | ------------------- | ------ |
| Pull request to `main`            | yes         | no                  | no     |
| Merge to `main`                   | yes         | yes, blocks nothing | no     |
| Release pull request, draft       | no          | no                  | no     |
| Release pull request, ready       | yes         | yes, required       | no     |
| Merge of the release pull request | yes         | yes, on the tag     | yes    |

- **Fast checks:** lint, format, package builds, types, and the unit and component tests in two
  parallel jobs. They use no database and no secret.
- **Full checks:** API integration tests, Playwright, and the builds of the API, web and docs.

To release:

1. release-please keeps one draft pull request, `chore: release X.Y.Z`, with what was merged since
   the last release.
2. Apply the pending additions to production, as in [database migrations](./database-migrations.md).
3. Mark the pull request ready. Every later merge to `main` updates it and runs the checks again.
4. Merge it. The same workflow run creates the tag, checks that exact commit and deploys it.

An urgent fix takes the same path: a pull request, then a release.

To roll back, open the run of the older release and re-run its `Deploy / Deploy to production` job. This does not undo
database migrations. GitHub allows a re-run for 30 days; after that, revert and release.

## Decisions

- **Full checks run on the release, not on every pull request.** Playwright made every pull request
  wait over five minutes, and each layer of a stack paid it again. A regression can reach `main`, but
  not production. _Rejected:_ no checks on pull requests, because the pre-push hook only lints and
  formats. _Reopen when:_ a release is blocked by a regression that is hard to trace to its merge.
- **Full checks run one at a time.** Each run pushes its schema to the one shared Neon test branch,
  and parallel runs could drop each other's columns. The weekly reset waits in the same queue. _Rejected:_ a Neon branch per pull request,
  which is more to maintain. _Reopen when:_ waiting for that queue delays releases.
- **One version for web and API.** They share workspace packages, so separate versions could put two
  builds of the same code in production. _Rejected:_ a version per app. _Reopen when:_ they stop
  sharing packages.
- **Mobile and docs do not cut releases.** Neither has a deploy workflow. _Rejected:_ versioning them
  with the web app. _Reopen when:_ mobile gets a build pipeline; it then needs its own version.
- **The deploy is a job of the release run.** It can require the checks of the same commit, which a
  workflow started by the tag cannot. _Rejected:_ a workflow on `push: tags`. _Reopen when:_ web and
  API need to deploy separately.
- **No `hotfix` branch.** Opening a pull request to it deployed to production before the merge.
  _Rejected:_ keeping it for emergencies. _Reopen when:_ `main` holds work that cannot ship while
  production needs a fix.

## Gotchas

- Re-run only the failed jobs of a release. "Re-run all jobs" finds the release already created, so
  it skips the deploy.
- If the deploy stops on a missing table or column, apply the migration and re-run the failed job.
- `RELEASE_PLEASE_TOKEN` lives in the `production` environment. When it expires, the
  `Update or cut the release` job fails and nothing can be released.
- The ruleset on `main` requires `Validate PR` and `Playwright E2E` by name. The second is skipped on
  ordinary pull requests, and GitHub counts skipped as passing.
- Only `feat`, `fix`, `perf`, `revert` and `refactor` commits outside `apps/mobile` and
  `apps/documentation` appear in the changelog. The other types, and a title that is not a
  Conventional Commit, do not open a release on their own: use `fix` for anything that must reach
  production. Nothing checks the title.
