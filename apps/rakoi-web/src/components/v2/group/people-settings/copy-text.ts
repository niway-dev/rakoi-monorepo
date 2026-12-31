/**
 * Writes to the clipboard. `value` may still be on its way: Safari only allows a
 * write that starts during the tap, so the pending text is handed to the
 * clipboard instead of being awaited first.
 */
export async function copyText(value: string | Promise<string>): Promise<void> {
  if (typeof value === "string") return navigator.clipboard.writeText(value);
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard.write) {
    return navigator.clipboard.writeText(await value);
  }
  const blob = value.then((text) => new Blob([text], { type: "text/plain" }));
  return navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]);
}
