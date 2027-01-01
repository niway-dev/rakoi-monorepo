# Rakoi

Rakoi splits shared expenses between friends and keeps track of who owes whom. It is made for Peru and Latin America: a debt can be settled with Yape, Plin, a transfer or cash.

Use it at [rakoi.app](https://rakoi.app).

- **Groups:** add expenses, split them and see a short list of payments that settles the debts.
- **People without an account:** add someone by name; they can claim their place later.
- **Public summary:** share a link that anyone can open without signing in.
- **Recurring groups:** bills that repeat, such as rent or subscriptions.
- **Wallet:** your own income and spending, apart from any group.
- **Several currencies** in the same group.

The name comes from three Quechua words: _rakiy_ (to split), _qori_ (gold) and _ayni_ (reciprocity).

## Structure

A Bun and Turborepo monorepo in TypeScript, with DDD and hexagonal architecture.

| Path                               | What it is                                                                  |
| ---------------------------------- | --------------------------------------------------------------------------- |
| `apps/rakoi-web`                   | Web app: TanStack Start on Cloudflare Workers                               |
| `apps/rakoi-api`                   | API: Hono and oRPC on Cloudflare Workers                                    |
| `apps/mobile`                      | Mobile app: Expo (React Native), in progress                                |
| `apps/documentation`               | Documentation site: Astro Starlight                                         |
| `packages/domain`                  | Schemas, types, constants and repository interfaces. No infrastructure      |
| `packages/application`             | Use cases, which depend only on the domain interfaces                       |
| `packages/api-contract`            | The API contract that the web app, the mobile app and the API share         |
| `packages/infra-*`                 | Database (Drizzle on Neon), auth (Better Auth), email, Cloudflare, env vars |
| `packages/web-ui`                  | StyleX components from the @niway registry, on Base UI, shipped as source   |
| `packages/i18n`, `packages/config` | Translations; shared TypeScript configuration                               |

The dependency rule is strict: `domain <- application <- infra-*`, and only the apps wire them together. [CLAUDE.md](CLAUDE.md) has the rules, and [the documentation](apps/documentation/src/content/docs) explains them.

## Local development

You need [Bun](https://bun.sh) 1.3.4 and a Postgres database on [Neon](https://neon.tech). Another Postgres does not work as it is, because the app uses Neon's HTTP driver.

1. Install the dependencies and build the shared packages:

   ```bash
   bun install
   bunx turbo run build --filter='@rakoi/*'
   ```

2. Create the env files:

   ```bash
   cp apps/rakoi-api/.env.example apps/rakoi-api/.env
   cp apps/rakoi-web/.env.example apps/rakoi-web/.env
   ```

   Set `DATABASE_URL` in both files to your Neon connection string, without quotes, and `BETTER_AUTH_SECRET` in the API file to the output of `openssl rand -base64 32`. The other values work as they are: without real Resend and PostHog keys, no email or analytics event is sent.

3. Create the tables:

   ```bash
   bun run db:migrate
   ```

4. Start the API (port 3000) and the web app:

   ```bash
   bunx turbo run dev --filter=rakoi-api --filter=rakoi-web
   ```

   Open http://localhost:3001.

For the mobile app, copy `apps/mobile/.env.example` to `apps/mobile/.env` and run `bun run --cwd apps/mobile dev`.

## Scripts

- `bun run build`: build everything · `bun run preview:local`: run the production build locally
- `bun run lint` / `bun run format`: lint / format
- `bun run check-types`: type-check · `bun run test`: unit and component tests
- `bun run test:e2e`: end-to-end tests, which need a [test database](apps/documentation/src/content/docs/testing/overview.mdx)
- `bun run db:generate`: write a migration · `bun run db:migrate`: apply them; it stops if one deletes something
- `bun run db:studio`: browse the database

[Database migrations](docs/features/database-migrations.md) explains the other `db:*` scripts.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) before you open an issue or a pull request, and follow the [code of conduct](CODE_OF_CONDUCT.md). Report vulnerabilities privately, as [SECURITY.md](SECURITY.md) describes.

## License

Copyright (c) 2026 Cristian Sotomayor / Niway.

Rakoi is published under the [GNU AGPL, version 3 only](LICENSE) (`AGPL-3.0-only`). Files in `packages/web-ui` that come from other projects keep their MIT license; its [NOTICE](packages/web-ui/NOTICE) lists those projects.

You can use, modify and sell Rakoi. If you distribute a version, or let people use a modified version over a network, the AGPL requires you to offer those users its complete source code under the same license. This summary does not replace the license text.

The license covers the code. It gives no right to the Rakoi name, logo or domain.
