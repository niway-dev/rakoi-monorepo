import type { GroupDetailResult } from "@rakoi/api-contract";
import { memberNames } from "../group/member-names";

/**
 * The members as the form lists them: the current user first, then by name. The
 * API returns them in no fixed order, and the first ones carry a split's
 * leftover cents.
 */
export function formMembers(
  { members, currentMemberId }: GroupDetailResult,
  unnamed: string,
): Array<{ id: string; name: string }> {
  const names = memberNames(
    members.map((member) => ({ memberId: member.id, name: member.displayName })),
    unnamed,
  );
  const mine = (id: string) => Number(id === currentMemberId);

  return members
    .map((member) => ({ id: member.id, name: names.get(member.id)! }))
    .sort(
      (a, b) => mine(b.id) - mine(a.id) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id),
    );
}
