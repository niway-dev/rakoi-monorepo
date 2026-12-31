import * as SecureStore from "expo-secure-store";

/**
 * Small synchronous key-value store for preferences. The web build uses
 * `storage.web.ts`. The keychain can refuse to answer; losing a preference is
 * better than an app that does not open.
 */
export const storage = {
  get: (key: string): string | null => {
    try {
      return SecureStore.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string): void => {
    try {
      SecureStore.setItem(key, value);
    } catch {
      // The preference lasts until the app closes.
    }
  },
};
