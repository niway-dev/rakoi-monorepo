import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  "packages/domain",
  "packages/i18n",
  "packages/application",
  "packages/api-contract",
  "packages/infra-db",
  "packages/infra-email",
  "packages/infra-rates",
  "packages/web-ui",
  "apps/rakoi-web",
  "apps/rakoi-api",
  "apps/mobile",
]);
