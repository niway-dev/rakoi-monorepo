/** The parts of a member the group rules look at. */
interface Member {
  id: string;
  role: string;
  isOffline: boolean;
}

/** Whether you run the group. Mirrors the checks of the API. */
export function isGroupAdmin(members: Member[], currentMemberId: string): boolean {
  return members.find((m) => m.id === currentMemberId)?.role === "admin";
}

/** Admins remove anyone else; the rest, only people without an account. */
export function canRemoveMember(
  members: Member[],
  currentMemberId: string,
  member: Member,
): boolean {
  if (member.id === currentMemberId) return false;
  return member.isOffline || isGroupAdmin(members, currentMemberId);
}
