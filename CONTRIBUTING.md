# Contributing to Rakoi

Bug reports, ideas and questions are welcome. Everyone who takes part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Report a bug or suggest a feature

1. Search the [open issues](https://github.com/niway-dev/rakoi-monorepo/issues) first.
2. For a bug, give the app (web or mobile), the steps to reproduce it, and what you expected.
3. For a feature, describe the problem before the solution.

Remove names, amounts and share links of real groups from your screenshots.

Do not report a vulnerability in an issue. [SECURITY.md](SECURITY.md) has the private channel.

## Code contributions

**We do not merge outside code yet.** It needs a contributor agreement that is not written yet. Until it is, open an issue and describe the change. You are free to fork Rakoi under its [license](README.md#license).

## Work on the code

The README has the [local development](README.md#local-development) steps. Before you change something, read [CLAUDE.md](CLAUDE.md), which holds the architecture and testing rules, and the document of the feature in [the documentation](apps/documentation/src/content/docs/features) or in [docs/features](docs/features).

## Pull requests

- Work on a branch. Nothing is pushed directly to `main`.
- Write the failing test first. `bun run lint`, `bun run check-types` and `bun run test` must pass.
- Commit messages and pull request titles follow [Conventional Commits](https://www.conventionalcommits.org/), for example `fix(web): keep a just-added member in the split`.
- A change to the database schema needs a migration: `bun run db:generate --name <change>`.
- A pull request from a fork skips the checks that need the test database. [Continuous integration](apps/documentation/src/content/docs/testing/ci.mdx) lists them.
