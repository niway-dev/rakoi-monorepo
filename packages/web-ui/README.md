# @rakoi/web-ui

The shared UI components of the web app: [`@niway`](https://ui.niway.dev) registry components
(StyleX on Base UI), copied into this package. There is no runtime dependency on the registry and no
build step: the package exports its TypeScript source, and the web app compiles it.

Why it is built this way:
[ADR 0003](../../apps/documentation/src/content/docs/architecture/decisions/0003-niway-registry-for-web-ui.mdx).

## Usage

```tsx
import { Button, Card, Toaster, toast } from "@rakoi/web-ui";
```

```css
/* the app's src/index.css */
@layer reset;

@import "@rakoi/web-ui/styles.css";

@stylex;
```

Override a component with `style`, a StyleX style. Components take no `className`, and spreading
`{...stylex.props(...)}` onto one silently replaces its own classes.

```tsx
const styles = stylex.create({ wide: { width: "100%" } });

<Button style={styles.wide}>Save</Button>;
```

A component sets `paddingBlock` and `paddingInline`, so override those two. `padding` has no effect
on it. Controls that take a trigger use Base UI's `render` prop: `<DialogTrigger render={<Button />}>`.

A web app needs, next to the stylesheet above:

- the StyleX Babel and PostCSS plugins, with `@rakoi/web-ui/*` in `aliases`;
- a PostCSS `include` that covers `packages/web-ui/src/**/*.{ts,tsx}`. A file outside the globs
  renders unstyled while build and type-check stay green;
- `react`, `react-dom` and `@base-ui/react` in Vite's `resolve.dedupe`.

`apps/rakoi-web` has all three (`stylex.options.cjs`, `postcss.config.cjs`, `vite.config.ts`).

## Global CSS and the theme

`src/styles.css` is the only stylesheet of the package an app imports:

- `src/lib/tokens.css`: the `@niway` default values;
- `src/lib/marea.css`: Marea, the Rakoi palette and Geist over them;
- `src/lib/reset.css`: the browser defaults the components and screens are drawn against;
- the page rules: font, background, borders and focus rings.

Every global rule is in `@layer reset`, which the app declares before StyleX's layers. A rule outside
a layer beats every component style.

Dark values follow the `.dark` class on `<html>`, or the system setting when neither `.dark` nor
`.light` is set. Set the class only there: a few variables refer to others and resolve on `<html>`,
so a nested `.dark` block would keep their light values.

Colors that have no `@niway` name, and the money and title text styles:

```ts
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
```

Cyan fills only the amount card; violet is a small accent.

## Adding and updating components

From this folder:

```bash
bunx shadcn@4.24.1 add @niway/<name>
```

Then export it from `src/index.ts`, and put back any `catalog:` entries the CLI replaced with a
version range in `package.json`.

The files copied from the registry are excluded from `oxfmt` (see `.oxfmtrc.json`), so they stay as
the CLI wrote them and it skips the ones it finds unchanged. A new shared file in `src/lib` needs its
own entry there.

The CLI still asks to overwrite a file that differs: one with local edits, or one the registry has
changed since it was copied. **Answer no**, then merge that file by hand. Run `add` in a terminal:
without one, the question cannot be answered, and the command exits 0 having created nothing.

Do not pass `--overwrite` for `@niway/theme` or a theme: those files hold brand values. To update a
component, preview with `--diff` first and merge by hand if the file has local changes.

`components.json` still has a Tailwind block because the CLI rejects the file without it. Nothing in
this repository uses Tailwind.

## What is not from the registry

- `src/components/ui/sidebar.tsx`: the registry has no sidebar. It comes from monorepo-template and
  reads two variables of ours, `--sidebar-background` and `--sidebar-active-background`; keep them
  when updating it.
- `src/components/markdown-content.tsx`: renders Markdown with its own CSS. No app screen uses it
  today.

## Development

```bash
bun run check-types
bun run test          # Vitest, with the StyleX Babel plugin
```

Licenses are in [NOTICE](NOTICE).
