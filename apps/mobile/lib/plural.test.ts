import { describe, expect, it, afterEach, vi } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";
import { plural } from "./plural";

it("agrees in number in Spanish with the nouns the screens use", () => {
  expect(plural(1, es.nouns.people)).toBe("1 persona");
  expect(plural(4, es.nouns.people)).toBe("4 personas");
  expect(plural(0, es.nouns.expenses)).toBe("0 gastos");
  expect(plural(1, es.nouns.expenses)).toBe("1 gasto");
});

it("agrees in number in English with the nouns the screens use", () => {
  expect(plural(1, en.nouns.people)).toBe("1 person");
  expect(plural(4, en.nouns.people)).toBe("4 people");
  expect(plural(0, en.nouns.expenses)).toBe("0 expenses");
  expect(plural(1, en.nouns.expenses)).toBe("1 expense");
});

describe("plural on Hermes", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("does not need Intl.PluralRules, which the phone's JavaScript engine lacks", () => {
    vi.stubGlobal("Intl", { ...Intl, PluralRules: undefined });

    expect(plural(1, { one: "gasto", other: "gastos" })).toBe("1 gasto");
    expect(plural(4, { one: "person", other: "people" })).toBe("4 people");
  });
});
