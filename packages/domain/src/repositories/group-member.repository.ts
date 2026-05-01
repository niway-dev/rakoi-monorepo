import type { GroupMember } from "../types/entities";

export interface IGroupMemberRepository {
  verifyActiveMembership(groupId: string, userId: string): Promise<GroupMember | null>;
  getActiveMembers(groupId: string): Promise<
    {
      memberId: string;
      userId: string | null;
      displayName: string;
      isOffline: boolean;
    }[]
  >;
  getActiveMembersWithUserInfo(groupId: string): Promise<
    {
      memberId: string;
      userId: string | null;
      displayName: string;
      email: string | null;
      role: string;
      isOffline: boolean;
    }[]
  >;
  getActiveMemberCount(groupId: string): Promise<number>;
  getActiveMemberCountsByGroupIds(groupIds: string[]): Promise<Record<string, number>>;
  getActiveMembersByGroupIds(groupIds: string[]): Promise<
    Record<
      string,
      {
        memberId: string;
        userId: string | null;
        displayName: string;
        isOffline: boolean;
      }[]
    >
  >;
  findById(memberId: string): Promise<GroupMember | null>;
  findByGroupAndUser(groupId: string, userId: string): Promise<GroupMember | null>;
  addMember(
    groupId: string,
    userId: string,
    displayName: string,
    role: string,
  ): Promise<GroupMember>;
  addOfflineMember(groupId: string, displayName: string, invitedBy: string): Promise<GroupMember>;
  updateRole(memberId: string, role: string): Promise<void>;
  rejoin(membershipId: string): Promise<void>;
  removeMember(memberId: string): Promise<void>;
  hasExpenseHistory(memberId: string): Promise<boolean>;
  getGroupIdsForUser(
    userId: string,
  ): Promise<{ groupId: string; memberId: string; pinnedAt: Date | null }[]>;
  setPinnedAt(memberId: string, pinnedAt: Date | null): Promise<void>;
  listUnclaimedOfflineMembers(groupId: string): Promise<Array<{ id: string; displayName: string }>>;
  claimOfflineMember(input: {
    groupId: string;
    memberId: string;
    userId: string;
  }): Promise<{ memberId: string; groupId: string }>;
}
