# Rakoi

A production-ready monorepo with DDD + Hexagonal Architecture, authentication, deployment configs, and a Todo CRUD example. Built with TypeScript, Bun, and Turborepo.

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) v1.3.4 or higher
- PostgreSQL database (e.g., [Neon](https://neon.tech))

### Installation

1. Clone the repository:

```bash
git clone <repository-url>
cd rakoi
```

2. Install dependencies:

```bash
bun install
```

3. Set up environment variables:

   **With dotenvx (recommended):**

   Get the `.env.keys` file from your team lead and place it at the repo root. The encrypted `.env` files are already committed -- dotenvx decrypts them automatically at runtime.

   **Manual setup (from scratch):**

   Copy the `.env.example` files and fill in your values:

   ```bash
   # Fullstack app
   cp apps/fullstack-fn-only/.env.example apps/fullstack-fn-only/.env

   # Mobile (if needed)
   cp apps/mobile/.env.example apps/mobile/.env
   ```

   Required variables:

   | Variable             | Apps              | Description                             |
   | -------------------- | ----------------- | --------------------------------------- |
   | `DATABASE_URL`       | fullstack-fn-only | Neon PostgreSQL connection string       |
   | `BETTER_AUTH_SECRET` | fullstack-fn-only | `openssl rand -base64 32`               |
   | `BETTER_AUTH_URL`    | fullstack-fn-only | App URL (e.g., `http://localhost:3000`) |

4. Create the tables in a new database:

```bash
bun run db:migrate
```

If `db:push` created your database, run `DATABASE_URL="<url>" bun run db:baseline` once first.

5. Start the development server:

```bash
bun run dev:fullstack-fn
```

The application will be available at http://localhost:3000.

## Project Structure

```
rakoi/
├── apps/
│   ├── fullstack-fn-only/ # Fullstack app (TanStack Start with serverFn)
│   ├── mobile/            # Mobile app (Expo / React Native)
│   └── fumadocs/          # Documentation site (Next.js)
│
├── packages/
│   ├── domain/            # Pure business logic: schemas, types, repository interfaces
│   ├── application/       # Use cases (depends only on domain interfaces)
│   ├── infra-db/          # Infrastructure: Drizzle schemas, repositories, mappers
│   ├── infra-auth/        # Infrastructure: Better Auth configuration
│   ├── infra-env/         # Infrastructure: Zod env validation schemas
│   ├── web-ui/            # Shared React UI components (shadcn/ui)
│   └── config/            # Shared TypeScript configuration
```

## Available Scripts

### Development

- `bun run dev` -- Start all applications in development mode
- `bun run dev:fullstack-fn` -- Start the fullstack app
- `bun run dev:native` -- Start the mobile app

### Building

- `bun run build` -- Build all applications for production

### Database

- `bun run db:studio` -- Open Drizzle Studio (database GUI)
- `bun run db:generate` -- Generate migration files
- `bun run db:migrate` -- Run database migrations; stops if one deletes something
- `bun run db:migrate:deletions` -- Also run migrations that delete something, after the deploy
- `bun run db:baseline` -- Adopt migrations on a database built with `db:push` (once)
- `bun run db:push` -- Push the schema to a disposable database, never to production

### Code Quality

- `bun run check-types` -- Check TypeScript types across all packages
- `bun run lint` -- Lint all files with oxlint
- `bun run format` -- Format all files with oxfmt
- `bun run format:tracked` -- Format only git-tracked files
- `bun run check` -- Run both lint and format

## Architecture

This project follows DDD + Hexagonal Architecture with a layer-first package structure. The dependency rule is strict: inner layers never depend on outer layers.

```
                ┌─────────────────┐
                │     domain      │  Pure. No dependencies.
                │  schemas, types │  Schemas, types, repository interfaces.
                │  repo interfaces│
                └────────┬────────┘
                         │
             ┌───────────┼───────────┐
             v                       v
      ┌──────────────┐       ┌──────────────┐
      │  application │       │   infra-db   │
      │  (use cases) │       │   infra-auth │
      │              │       │              │
      │  imports     │       │  implements  │
      │  from domain │       │  domain      │
      └──────┬───────┘       └──────┬───────┘
             │                      │
             └──────────┬───────────┘
                        v
                 ┌─────────────┐
                 │    apps     │  Wire everything together.
                 │  fullstack  │  Dependency injection happens here.
                 │   mobile    │
                 └─────────────┘
```

The Todo CRUD example demonstrates this architecture end-to-end:

1. **Domain** -- Zod schemas (`TodoBase`, `CreateTodo`, `UpdateTodo`) and repository interface (`ITodoRepository`)
2. **Application** -- Use cases (`createTodo`, `listTodos`, `updateTodo`, `deleteTodo`)
3. **Infrastructure** -- Drizzle table definition, `TodoRepository` implementation, `mapTodoToDomain` mapper
4. **Fullstack App** -- TanStack Start serverFn + pages under `/_authenticated/todos/`

## Tech Stack

| Layer         | Technology                             |
| ------------- | -------------------------------------- |
| Runtime       | Bun                                    |
| Language      | TypeScript                             |
| Monorepo      | Turborepo + Bun Workspaces             |
| Fullstack     | TanStack Start, React, TanStack Router |
| Mobile        | Expo (React Native)                    |
| Database      | Neon PostgreSQL, Drizzle ORM           |
| Auth          | Better Auth                            |
| UI Components | shadcn/ui, Tailwind CSS                |
| Linting       | oxlint                                 |
| Formatting    | oxfmt                                  |
| Deployment    | Cloudflare Workers                     |
| Documentation | Fumadocs (Next.js)                     |

## Deployment

The fullstack app deploys to Cloudflare Workers.

```bash
cd apps/fullstack-fn-only && bun run deploy
```

For Cloudflare Workers secrets:

```bash
wrangler secret put DATABASE_URL
wrangler secret put BETTER_AUTH_SECRET
wrangler secret put BETTER_AUTH_URL
```

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
