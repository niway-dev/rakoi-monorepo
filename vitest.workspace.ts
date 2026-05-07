import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  "packages/domain",
  "packages/application",
  "packages/api-contract",
  "apps/rakoi-web",
  "apps/rakoi-api",
]);
