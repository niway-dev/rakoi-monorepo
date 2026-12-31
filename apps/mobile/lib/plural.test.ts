import { expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";
import { plural } from "./plural";

it("agrees in number in Spanish with the nouns the screens use", () => {
  expect(plural("es", 1, es.nouns.people)).toBe("1 persona");
  expect(plural("es", 4, es.nouns.people)).toBe("4 personas");
  expect(plural("es", 0, es.nouns.expenses)).toBe("0 gastos");
  expect(plural("es", 1, es.nouns.expenses)).toBe("1 gasto");
});

it("agrees in number in English with the nouns the screens use", () => {
  expect(plural("en", 1, en.nouns.people)).toBe("1 person");
  expect(plural("en", 4, en.nouns.people)).toBe("4 people");
  expect(plural("en", 0, en.nouns.expenses)).toBe("0 expenses");
  expect(plural("en", 1, en.nouns.expenses)).toBe("1 expense");
});
