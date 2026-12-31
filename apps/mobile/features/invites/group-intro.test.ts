import { expect, it } from "vitest";

import { groupIntro } from "./group-intro";

it("closes the description with the size and currency of the group", () => {
  expect(
    groupIntro({ description: "Cuatro días en Cusco.", memberCount: 4, currencyCode: "PEN" }),
  ).toBe("Cuatro días en Cusco. Son 4 y usan soles.");
});

it("ends the description with a period when it has none", () => {
  expect(groupIntro({ description: "Playa", memberCount: 2, currencyCode: "USD" })).toBe(
    "Playa. Son 2 y usan dólares.",
  );
});

it("works without a description and for one person", () => {
  expect(groupIntro({ description: null, memberCount: 1, currencyCode: "PEN" })).toBe(
    "Hay 1 persona y usa soles.",
  );
});
