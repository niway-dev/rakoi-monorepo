import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  "packages/domain",
  "packages/application",
  "packages/api-contract",
  "packages/infra-email",
  "apps/rakoi-web",
  "apps/rakoi-api",
]);
