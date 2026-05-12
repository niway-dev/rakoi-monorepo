// @ts-check
import { defineConfig } from "astro/config";
import starlight from "@astrojs/starlight";
import mermaid from "astro-mermaid";

// https://astro.build/config
export default defineConfig({
  markdown: {
    syntaxHighlight: {
      type: "shiki",
      excludeLangs: ["mermaid"],
    },
  },
  integrations: [
    mermaid({ autoTheme: true }),
    starlight({
      title: "Rakoi",
      social: [
        { icon: "github", label: "GitHub", href: "https://github.com/niway/rakoi-monorepo" },
      ],
      components: {
        Head: "./src/overrides/Head.astro",
      },
      sidebar: [
        { label: "Changelog", slug: "changelog" },
        { label: "Environment Variables", slug: "environment-variables" },
        {
          label: "Architecture",
          collapsed: true,
          autogenerate: { directory: "architecture" },
        },
        {
          label: "Testing",
          collapsed: true,
          autogenerate: { directory: "testing" },
        },
        {
          label: "Features",
          items: [
            {
              label: "Groups",
              collapsed: true,
              autogenerate: { directory: "features/groups" },
            },
            {
              label: "Expenses",
              collapsed: true,
              autogenerate: { directory: "features/expenses" },
            },
            {
              label: "Settlements",
              collapsed: true,
              autogenerate: { directory: "features/settlements" },
            },
            {
              label: "Social",
              collapsed: true,
              autogenerate: { directory: "features/social" },
            },
            {
              label: "Landing",
              collapsed: true,
              autogenerate: { directory: "features/landing" },
            },
            {
              label: "Analytics",
              collapsed: true,
              autogenerate: { directory: "features/analytics" },
            },
            {
              label: "API Proxy",
              collapsed: true,
              autogenerate: { directory: "features/api-proxy" },
            },
            {
              label: "Observability",
              collapsed: true,
              autogenerate: { directory: "features/observability" },
            },
          ],
        },
        {
          label: "Frontend",
          collapsed: true,
          autogenerate: { directory: "frontend" },
        },
        {
          label: "Plans",
          collapsed: true,
          autogenerate: { directory: "plans" },
        },
        {
          label: "Prompts",
          collapsed: true,
          autogenerate: { directory: "prompts" },
        },
      ],
    }),
  ],
});
