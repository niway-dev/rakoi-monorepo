import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetCookie = vi.fn();
const mockSetCookie = vi.fn();

vi.mock("@tanstack/react-start", () => ({
  createServerFn: (_opts?: unknown) => {
    let validatorFn: ((input: unknown) => unknown) | undefined;
    const builder = {
      inputValidator(fn: (input: unknown) => unknown) {
        validatorFn = fn;
        return builder;
      },
      handler(fn: (ctx?: { data: unknown }) => Promise<unknown>) {
        if (validatorFn) {
          return async ({ data }: { data: unknown }) => {
            const validated = validatorFn!(data);
            return fn({ data: validated });
          };
        }
        return async () => fn(undefined);
      },
    };
    return builder;
  },
}));

vi.mock("@tanstack/react-start/server", () => ({
  getCookie: (...a: unknown[]) => mockGetCookie(...a),
  setCookie: (...a: unknown[]) => mockSetCookie(...a),
}));

import { getTheme } from "../get-theme";
import { setTheme } from "../set-theme";

beforeEach(() => {
  mockGetCookie.mockReset();
  mockSetCookie.mockReset();
});

describe("getTheme", () => {
  it("returns dark when no cookie is set", async () => {
    mockGetCookie.mockReturnValue(undefined);
    const result = await getTheme();
    expect(result).toBe("dark");
    expect(mockGetCookie).toHaveBeenCalledWith("rakoi:theme");
  });

  it("returns light when cookie is light", async () => {
    mockGetCookie.mockReturnValue("light");
    const result = await getTheme();
    expect(result).toBe("light");
  });

  it("returns dark when cookie is dark", async () => {
    mockGetCookie.mockReturnValue("dark");
    const result = await getTheme();
    expect(result).toBe("dark");
  });

  it("returns dark when cookie has an invalid value", async () => {
    mockGetCookie.mockReturnValue("blue");
    const result = await getTheme();
    expect(result).toBe("dark");
  });
});

describe("setTheme", () => {
  it("sets the cookie to light", async () => {
    await setTheme({ data: "light" });
    expect(mockSetCookie).toHaveBeenCalledWith("rakoi:theme", "light");
  });

  it("sets the cookie to dark", async () => {
    await setTheme({ data: "dark" });
    expect(mockSetCookie).toHaveBeenCalledWith("rakoi:theme", "dark");
  });

  it("throws when given an invalid value", async () => {
    await expect(setTheme({ data: "purple" as "light" })).rejects.toThrow();
  });
});
