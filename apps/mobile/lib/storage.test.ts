import { describe, expect, it, vi } from "vitest";

// The keychain can refuse, for example after a phone is restored from a backup.
vi.mock("expo-secure-store", () => ({
  getItem: () => {
    throw new Error("Could not decrypt the value");
  },
  setItem: () => {
    throw new Error("Could not encrypt the value");
  },
}));

import { storage } from "./storage";

describe("storage", () => {
  it("behaves as empty when the device refuses, so the app still opens", () => {
    expect(storage.get("rakoi.theme")).toBeNull();
    expect(() => storage.set("rakoi.theme", "dark")).not.toThrow();
  });
});
