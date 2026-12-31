/** Web counterpart of `storage.ts`: SecureStore has no web build, and browsers can block storage. */
export const storage = {
  get: (key: string): string | null => {
    try {
      return typeof localStorage === "undefined" ? null : localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set: (key: string, value: string): void => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // The preference lasts until the page closes.
    }
  },
};
