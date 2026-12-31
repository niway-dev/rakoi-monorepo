import * as SecureStore from "expo-secure-store";

/** Small synchronous key-value store. The web build uses `storage.web.ts`. */
export const storage = {
  get: (key: string): string | null => SecureStore.getItem(key),
  set: (key: string, value: string): void => SecureStore.setItem(key, value),
};
