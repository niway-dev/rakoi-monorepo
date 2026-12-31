# @rakoi/web-ui

Shared UI component library for the rakoi monorepo. It holds two generations of
components while the web app moves from one to the other.

| Entry              | Source                                      | Styling                                                  | Shipped as                            |
| ------------------ | ------------------------------------------- | -------------------------------------------------------- | ------------------------------------- |
| `@rakoi/web-ui`    | `src/legacy/`                               | Tailwind                                                 | Built library in `dist/`              |
| `@rakoi/web-ui/v2` | `src/components/`, `src/lib/`, `src/hooks/` | StyleX ([niway-ui](https://github.com/csdev19/niway-ui)) | Source only, compiled by the consumer |

New screens use `./v2`. Existing screens keep using the root entry until they are
rebuilt.

## Using v2

```tsx
import { Button, Dialog } from "@rakoi/web-ui/v2";
import "@rakoi/web-ui/v2/styles.css";
```

`v2/styles.css` does not load the Inter font; today it comes from the legacy
stylesheet. Its tokens also share names with the legacy theme (`--font-sans`,
`--radius-*`), so loading both on one page restyles the legacy components until
the Web v2 theme separates them.

Override a component's styles with its `style` prop, never with `className`.

The consumer compiles this source with StyleX, so it needs:

- the StyleX Babel and PostCSS plugins, with `@rakoi/web-ui/*` in `aliases`;
- a PostCSS `include` that covers `packages/web-ui/src/**/*.{ts,tsx}`.

`apps/rakoi-web` has both (`stylex.options.cjs`, `postcss.config.cjs`).

## Adding or updating a v2 component

```bash
cd packages/web-ui
bunx shadcn@4.24.1 add @niway/<name>
```

Then:

1. Answer **no** when the CLI asks to overwrite a file that already exists,
   unless updating that file is the point of the change.
2. Put the `catalog:` entries back in `package.json`: the CLI replaces them with
   version ranges.
3. Export the new component from `src/v2.ts`.

Files copied from the registry are excluded from the formatter in
`.oxfmtrc.json`, so `bunx shadcn@4.24.1 add @niway/<name> --diff` only shows
real upstream changes. `sidebar.tsx` and `markdown-content.tsx` are not in the
registry; they come from monorepo-template.

## Development

```bash
bun run build         # builds the legacy library into dist/
bun run build:watch   # the same, watching
bun run test          # Vitest, with the StyleX Babel plugin
```

Only the legacy library has a build output: `dist/index.es.js`, its type
declarations and `dist/index.css`.
