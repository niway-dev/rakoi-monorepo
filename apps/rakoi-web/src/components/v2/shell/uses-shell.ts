/**
 * Signed-in screens get the app shell. The join page is the exception: its
 * design is a standalone page under the public header.
 */
export function usesShell(matches: ReadonlyArray<{ routeId: string }>): boolean {
  const ids = matches.map((match) => match.routeId);
  return ids.includes("/_authenticated") && !ids.includes("/_authenticated/join/$inviteCode");
}
