import { expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import { groupIntro } from "./group-intro";

it("closes the description with the size and currency of the group", () => {
  expect(
    groupIntro({ description: "Cuatro días en Cusco.", memberCount: 4, currencyCode: "PEN" }, es),
  ).toBe("Cuatro días en Cusco. Son 4 y usan soles.");
  expect(
    groupIntro({ description: "Four days in Cusco.", memberCount: 4, currencyCode: "PEN" }, en),
  ).toBe("Four days in Cusco. There are 4 people using soles.");
});

it("ends the description with a period when it has none", () => {
  expect(groupIntro({ description: "Playa", memberCount: 2, currencyCode: "USD" }, es)).toBe(
    "Playa. Son 2 y usan dólares.",
  );
  expect(groupIntro({ description: "Beach", memberCount: 2, currencyCode: "USD" }, en)).toBe(
    "Beach. There are 2 people using dollars.",
  );
});

it("works without a description and for one person", () => {
  expect(groupIntro({ description: null, memberCount: 1, currencyCode: "PEN" }, es)).toBe(
    "Hay 1 persona y usa soles.",
  );
  expect(groupIntro({ description: null, memberCount: 1, currencyCode: "PEN" }, en)).toBe(
    "There is 1 person using soles.",
  );
});
