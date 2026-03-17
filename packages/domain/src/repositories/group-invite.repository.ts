import type { GroupInvite } from "../types/entities";

export interface IGroupInviteRepository {
  create(data: { groupId: string; code: string; createdBy: string }): Promise<GroupInvite>;
  findActiveByGroupId(groupId: string): Promise<GroupInvite | null>;
  findActiveByCode(code: string): Promise<GroupInvite | null>;
  incrementUseCount(inviteId: string): Promise<void>;
  deactivate(inviteId: string): Promise<void>;
}
