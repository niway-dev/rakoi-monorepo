import { describe, it, expect } from "vitest";
import { makeGroup, makeExpense, makeMember, makeSettlement } from "../builders";

describe("builders", () => {
  it("makeGroup returns a valid Group with overrides applied", () => {
    const group = makeGroup({ name: "Trip to Cusco" });
    expect(group.name).toBe("Trip to Cusco");
    expect(group.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(group.currencyCode).toBe("PEN");
  });

  it("makeMember, makeExpense, makeSettlement apply overrides", () => {
    expect(makeMember({ role: "admin" }).role).toBe("admin");
    expect(makeExpense({ amount: 5000 }).amount).toBe(5000);
    expect(makeSettlement({ status: "paid" }).status).toBe("paid");
  });
});
