import { expect, it } from "vitest";

import { plural } from "./plural";

it("agrees in number", () => {
  expect(plural(1, "persona")).toBe("1 persona");
  expect(plural(4, "persona")).toBe("4 personas");
  expect(plural(0, "gasto")).toBe("0 gastos");
});
