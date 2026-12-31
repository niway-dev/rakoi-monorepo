/** Web counterpart of `storage.ts`: SecureStore has no web implementation. */
export const storage = {
  get: (key: string): string | null =>
    typeof localStorage === "undefined" ? null : localStorage.getItem(key),
  set: (key: string, value: string): void => localStorage.setItem(key, value),
};
