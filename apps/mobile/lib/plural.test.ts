import { expect, it } from "vitest";

import { plural } from "./plural";

it("agrees in number in Spanish", () => {
  expect(plural("es", 1, "persona")).toBe("1 persona");
  expect(plural("es", 4, "persona")).toBe("4 personas");
  expect(plural("es", 0, "gasto")).toBe("0 gastos");
});

it("agrees in number in English", () => {
  expect(plural("en", 1, "expense")).toBe("1 expense");
  expect(plural("en", 4, "expense")).toBe("4 expenses");
  expect(plural("en", 2, "box")).toBe("2 boxes");
  expect(plural("en", 2, "day")).toBe("2 days");
});
