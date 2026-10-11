/** Wire types mirroring `groups.contract.ts` (getInvitePreview / joinGroup). */
export interface InvitePreview {
  group: {
    id: string;
    name: string;
    description: string | null;
    memberCount: number;
    currencyCode: string;
  };
  userMembershipStatus: "active" | "left" | "none";
  offlineMembers: { id: string; displayName: string }[];
}

export interface JoinGroupResult {
  groupId: string;
  groupName: string;
}
