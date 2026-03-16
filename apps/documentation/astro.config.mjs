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
          label: "Authentication",
          collapsed: true,
          autogenerate: { directory: "authentication" },
        },
        {
          label: "Backend",
          collapsed: true,
          autogenerate: { directory: "backend" },
        },
        {
          label: "Frontend",
          collapsed: true,
          autogenerate: { directory: "frontend" },
        },
        {
          label: "Features",
          items: [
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
              label: "Expenses",
              collapsed: true,
              autogenerate: { directory: "features/expenses" },
            },
          ],
        },
      ],
    }),
  ],
});
