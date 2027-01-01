import { describe, expect, it } from "vitest";

import { en } from "./en";
import { es } from "./es";

type Shape = { [key: string]: Shape | "function" | "string" };

function shapeOf(value: Record<string, unknown>): Shape {
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => {
      if (typeof item === "function") return [key, "function"];
      if (typeof item === "string") return [key, "string"];
      if (item && typeof item === "object") return [key, shapeOf(item as Record<string, unknown>)];
      throw new Error(`${key} is neither copy nor a group of copy`);
    }),
  );
}

describe("catalogs", () => {
  it("have the same keys and value kinds in Spanish and English", () => {
    expect(shapeOf(en)).toEqual(shapeOf(es));
  });

  it("hold text, not empty strings", () => {
    const strings: string[] = [];
    const walk = (value: unknown, path: string) => {
      if (typeof value === "string") {
        if (!value.trim()) strings.push(path);
      } else if (value && typeof value === "object") {
        for (const [key, item] of Object.entries(value)) walk(item, `${path}.${key}`);
      }
    };
    walk(es, "es");
    walk(en, "en");
    expect(strings).toEqual([]);
  });
});
