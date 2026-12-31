import { describe, expect, it } from "vitest";
import { getInitials } from "../initials";

describe("getInitials", () => {
  it("takes the first letters of the first two words", () => {
    expect(getInitials("Lucía Paredes")).toBe("LP");
  });

  it("skips joining words", () => {
    expect(getInitials("Viaje a Cusco")).toBe("VC");
    expect(getInitials("Depa en Miraflores")).toBe("DM");
  });

  it("takes two letters of a single word", () => {
    expect(getInitials("Asado")).toBe("AS");
  });

  it("ignores emoji and punctuation", () => {
    expect(getInitials("🏖 Playa · 2026")).toBe("P2");
  });

  it("keeps letters outside the basic plane whole", () => {
    expect(getInitials("𝓙𝓸𝓱𝓷 𝓓𝓸𝓮")).toBe("𝓙𝓓");
    expect(getInitials("𝓙𝓸𝓱𝓷")).toBe("𝓙𝓸");
  });

  it("falls back to a mark for an empty name", () => {
    expect(getInitials("   ")).toBe("?");
  });
});
