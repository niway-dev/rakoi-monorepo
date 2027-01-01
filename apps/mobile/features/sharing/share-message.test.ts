import { describe, expect, it } from "vitest";

import { en } from "@/i18n/en";
import { es } from "@/i18n/es";

import { buildSummaryMessage, shareUrl, whatsappUrl } from "./share-message";

describe("shareUrl", () => {
  it("points to the public summary page on the web", () => {
    expect(shareUrl("https://rakoi.app", "abc123")).toBe("https://rakoi.app/s/abc123");
    expect(shareUrl("https://rakoi.app/", "abc123")).toBe("https://rakoi.app/s/abc123");
  });
});

describe("buildSummaryMessage", () => {
  it("names the group and carries the link", () => {
    expect(buildSummaryMessage("Viaje a Cusco", "https://rakoi.app/s/abc", es)).toBe(
      "Cuentas de Viaje a Cusco: https://rakoi.app/s/abc",
    );
    expect(buildSummaryMessage("Trip", "https://rakoi.app/s/abc", en)).toBe(
      "Balances for Trip: https://rakoi.app/s/abc",
    );
  });
});

describe("whatsappUrl", () => {
  it("encodes the message", () => {
    expect(whatsappUrl("Cuentas de Año & más")).toBe(
      "https://wa.me/?text=Cuentas%20de%20A%C3%B1o%20%26%20m%C3%A1s",
    );
  });
});
