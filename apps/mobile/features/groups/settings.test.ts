import { describe, expect, it } from "vitest";

import { es } from "@/i18n/es";
import { deleteGroupBody, groupUpdate, peopleCaption } from "./settings";

const group = { currencyCode: "PEN" };

describe("deleteGroupBody", () => {
  it("says what is still owed to you", () => {
    expect(
      deleteGroupBody(
        { ...group, balancesByCurrency: [{ currency: "PEN", amountMinor: 36500 }] },
        es,
      ),
    ).toBe("Todavía te deben S/ 365.00 aquí.");
  });

  it("says what you still owe", () => {
    expect(
      deleteGroupBody(
        { ...group, balancesByCurrency: [{ currency: "PEN", amountMinor: -2050 }] },
        es,
      ),
    ).toBe("Todavía debes S/ 20.50 aquí.");
  });

  it("says both when they are in different currencies, group currency first", () => {
    const balancesByCurrency = [
      { currency: "USD", amountMinor: -2000 },
      { currency: "PEN", amountMinor: 36500 },
    ];
    expect(deleteGroupBody({ ...group, balancesByCurrency }, es)).toBe(
      "Todavía te deben S/ 365.00 y tú debes US$ 20.00 aquí.",
    );
  });

  it("never adds currencies together", () => {
    const balancesByCurrency = [
      { currency: "USD", amountMinor: 2000 },
      { currency: "PEN", amountMinor: 36500 },
    ];
    expect(deleteGroupBody({ ...group, balancesByCurrency }, es)).toBe(
      "Todavía te deben S/ 365.00 y US$ 20.00 aquí.",
    );
  });

  it("only says the group goes away when nothing is open", () => {
    expect(deleteGroupBody({ ...group, balancesByCurrency: [] }, es)).toBe(
      "El grupo desaparece para todos.",
    );
    expect(
      deleteGroupBody({ ...group, balancesByCurrency: [{ currency: "USD", amountMinor: 0 }] }, es),
    ).toBe("El grupo desaparece para todos.");
    expect(deleteGroupBody(group, es)).toBe("El grupo desaparece para todos.");
  });

  it("falls back to the balance in the group currency without the per-currency list", () => {
    expect(deleteGroupBody({ currencyCode: "USD", userBalance: -1500 }, es)).toBe(
      "Todavía debes US$ 15.00 aquí.",
    );
  });
});

describe("groupUpdate", () => {
  const stored = { name: "Viaje a Cusco", category: "travel" };

  it("trims the name and keeps the stored category", () => {
    expect(groupUpdate(stored, "  Viaje a Puno ")).toEqual({
      name: "Viaje a Puno",
      category: "travel",
    });
  });

  it("returns nothing when the name did not change", () => {
    expect(groupUpdate(stored, "Viaje a Cusco")).toBeNull();
    expect(groupUpdate(stored, " Viaje a Cusco  ")).toBeNull();
    expect(groupUpdate({ ...stored, name: "Viaje a Cusco " }, "Viaje a Cusco ")).toBeNull();
  });
});

describe("peopleCaption", () => {
  const person = (id: string, displayName: string) => ({ id, displayName });

  it("lists everyone by first name, you included", () => {
    const members = [
      person("1", "Andrea Salas"),
      person("2", "Diego Ruiz"),
      person("3", "Lucía Paredes"),
      person("4", "Mateo"),
    ];
    expect(peopleCaption(members, es)).toBe("Andrea, Diego, Lucía y Mateo");
  });

  it("reads well with one or two people", () => {
    expect(peopleCaption([person("1", "Andrea Salas")], es)).toBe("Andrea");
    expect(peopleCaption([person("1", "Andrea"), person("2", "Diego")], es)).toBe("Andrea y Diego");
  });

  it("keeps full names apart when two share the first one", () => {
    expect(peopleCaption([person("1", "Diego Ruiz"), person("2", "Diego Soto")], es)).toBe(
      "Diego Ruiz y Diego Soto",
    );
  });
});
