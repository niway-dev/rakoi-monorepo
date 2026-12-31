/** The parts of a member the group rules look at. */
interface Member {
  id: string;
  role: string;
  isOffline: boolean;
}

/** Whether you run the group. */
export function isGroupAdmin(members: Member[], currentMemberId: string): boolean {
  return members.find((m) => m.id === currentMemberId)?.role === "admin";
}

/**
 * Admins remove anyone else; the rest, only people without an account. The API
 * also refuses a non-admin when that person already has expenses, which the
 * member list does not say: `removeMemberFailure` explains it afterwards.
 */
export function canRemoveMember(
  members: Member[],
  currentMemberId: string,
  member: Member,
): boolean {
  if (member.id === currentMemberId) return false;
  return member.isOffline || isGroupAdmin(members, currentMemberId);
}

/** What to say when the API does not remove someone. It gives no reason of its own. */
export function removeMemberFailure(members: Member[], currentMemberId: string): string {
  return isGroupAdmin(members, currentMemberId)
    ? "No pudimos quitar a esa persona. Inténtalo otra vez."
    : "No pudimos quitar a esa persona. Si ya tiene gastos, solo un admin puede hacerlo.";
}
