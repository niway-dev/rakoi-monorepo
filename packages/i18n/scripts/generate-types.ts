import { writeFileSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const enPath = resolve(root, "../messages/en.json");
const outPath = resolve(root, "../src/messages.generated.ts");

const en = JSON.parse(readFileSync(enPath, "utf-8")) as Record<string, unknown>;

function flatten(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return typeof v === "object" && v !== null && !Array.isArray(v)
      ? flatten(v as Record<string, unknown>, key)
      : [key];
  });
}

const keys = flatten(en);
const union = keys.map((k) => `  | '${k}'`).join("\n");

const output = `// AUTO-GENERATED — do not edit. Run bun run generate:types to regenerate.

export type MessageKey =
${union}

export type MessageNamespace = MessageKey extends \`\${infer N}.\${string}\` ? N : never
`;

writeFileSync(outPath, output);
console.log(`Generated ${keys.length} message keys → ${outPath}`);
