---
paths: [apps/*/src/routes/**, apps/*/src/components/**]
---

When writing or modifying routes and components, check if relevant frontend docs exist
under `apps/documentation/src/content/docs/` for data loading and UI patterns.

Key docs to consider:

- `architecture/frontend/data-loading.mdx` — TanStack Router + Query data loading patterns
- `architecture/frontend/web-ui-package.mdx` — @rakoi/web-ui components and theme (and `packages/web-ui/README.md`)
- `architecture/frontend/mobile-app.mdx` — Mobile app structure and constraints

Only read docs relevant to the specific change being made.
