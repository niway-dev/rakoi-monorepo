import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

export default async function globalSetup() {
  mkdirSync(dirname("./e2e/.auth/user.json"), { recursive: true });
}
