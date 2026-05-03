import { describe, it, expectTypeOf } from "vitest";
import { contract } from "../index";

describe("api-contract", () => {
  it("exports a contract with a groups namespace", () => {
    expectTypeOf(contract.groups).not.toBeNever();
    expectTypeOf(contract.groups.listGroups).not.toBeNever();
    expectTypeOf(contract.groups.createGroup).not.toBeNever();
    expectTypeOf(contract.groups.getGroupDetail).not.toBeNever();
    expectTypeOf(contract.groups.getBalances).not.toBeNever();
  });
});
