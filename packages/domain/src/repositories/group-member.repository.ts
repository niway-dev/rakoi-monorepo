import type { GroupMember } from "../types/entities";

export interface IGroupMemberRepository {
  verifyActiveMembership(groupId: string, userId: string): Promise<GroupMember | null>;
  getActiveMembers(groupId: string): Promise<{ userId: string }[]>;
  getActiveMembersWithUserInfo(groupId: string): Promise<
    {
      memberId: string;
      userId: string;
      name: string;
      email: string;
      role: string;
    }[]
  >;
  getActiveMemberCount(groupId: string): Promise<number>;
  findByGroupAndUser(groupId: string, userId: string): Promise<GroupMember | null>;
  addMember(groupId: string, userId: string, role: string): Promise<void>;
  rejoin(membershipId: string): Promise<void>;
  getGroupIdsForUser(userId: string): Promise<string[]>;
}
