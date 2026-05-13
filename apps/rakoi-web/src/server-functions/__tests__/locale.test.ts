import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetCookie = vi.fn();
const mockSetCookie = vi.fn();
const mockGetRequestHeaders = vi.fn();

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
  getRequestHeaders: () => mockGetRequestHeaders(),
}));

import { getLocale } from "../get-locale";
import { setLocale } from "../set-locale";

beforeEach(() => {
  mockGetCookie.mockReset();
  mockSetCookie.mockReset();
  mockGetRequestHeaders.mockReset();
  mockGetRequestHeaders.mockReturnValue(new Headers());
});

describe("getLocale", () => {
  it("returns saved locale from cookie when valid (es)", async () => {
    mockGetCookie.mockReturnValue("es");
    const result = await getLocale();
    expect(result.locale).toBe("es");
    expect(mockGetCookie).toHaveBeenCalledWith("rakoi:locale");
  });

  it("returns saved locale from cookie when valid (en)", async () => {
    mockGetCookie.mockReturnValue("en");
    const result = await getLocale();
    expect(result.locale).toBe("en");
  });

  it("falls back to Accept-Language header when cookie is absent", async () => {
    mockGetCookie.mockReturnValue(undefined);
    mockGetRequestHeaders.mockReturnValue(
      new Headers({ "accept-language": "es-PE,es;q=0.9,en;q=0.8" }),
    );
    const result = await getLocale();
    expect(result.locale).toBe("es");
  });

  it("falls back to DEFAULT_LOCALE (en) when cookie absent and Accept-Language unsupported", async () => {
    mockGetCookie.mockReturnValue(undefined);
    mockGetRequestHeaders.mockReturnValue(
      new Headers({ "accept-language": "fr,de;q=0.9" }),
    );
    const result = await getLocale();
    expect(result.locale).toBe("en");
  });

  it("falls back to DEFAULT_LOCALE (en) when cookie has invalid value", async () => {
    mockGetCookie.mockReturnValue("fr");
    const result = await getLocale();
    expect(result.locale).toBe("en");
  });

  it("returns messages as a non-null object for the detected locale", async () => {
    mockGetCookie.mockReturnValue("es");
    const result = await getLocale();
    expect(typeof result.messages).toBe("object");
    expect(result.messages).not.toBeNull();
  });
});

describe("setLocale", () => {
  it("sets the cookie for es with correct options", async () => {
    await setLocale({ data: "es" });
    expect(mockSetCookie).toHaveBeenCalledWith("rakoi:locale", "es", {
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      path: "/",
    });
  });

  it("sets the cookie for en with correct options", async () => {
    await setLocale({ data: "en" });
    expect(mockSetCookie).toHaveBeenCalledWith("rakoi:locale", "en", {
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      path: "/",
    });
  });

  it("throws when given an invalid locale", async () => {
    await expect(setLocale({ data: "fr" as "en" })).rejects.toThrow();
  });
});
