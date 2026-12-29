import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { describe, expect, it, vi } from "vitest";

const require = createRequire(import.meta.url);
const expoRequire = createRequire(require.resolve("expo/package.json"));
const presetPath = expoRequire.resolve("babel-preset-expo");
const babel = createRequire(presetPath)("@babel/core");

/** Compile env.ts with the same preset Metro uses for a release build. */
function compileForRelease(): string {
  const filename = new URL("./env.ts", import.meta.url).pathname;
  const { code } = babel.transformSync(readFileSync(filename, "utf8"), {
    filename,
    babelrc: false,
    configFile: false,
    presets: [presetPath],
    caller: { name: "metro", bundler: "metro", platform: "android", isDev: false },
  });
  return code;
}

describe("env", () => {
  it("resolves the API URL in a release build, where process.env is empty", () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://api.example.com");
    const code = compileForRelease();
    vi.unstubAllEnvs();

    const module = { exports: {} as { env?: { EXPO_PUBLIC_API_URL: string } } };
    // The device has no environment variables, only what was inlined at build time.
    new Function("module", "exports", "require", "process", code)(module, module.exports, require, {
      env: {},
    });

    expect(module.exports.env?.EXPO_PUBLIC_API_URL).toBe("https://api.example.com");
  });
});
