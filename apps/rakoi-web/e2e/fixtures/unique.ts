import { randomUUID } from "node:crypto";

export function uniqueEmail(prefix = "e2e"): string {
  return `${prefix}-${Date.now()}-${randomUUID().slice(0, 8)}@test.rakoi.dev`;
}

export function uniqueName(prefix: string): string {
  return `${prefix} ${Date.now()}`;
}
