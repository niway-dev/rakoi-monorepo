import type { MemberBalance } from "../types/entities";

export interface IBalanceRepository {
  getMemberBalance(groupId: string, memberId: string): Promise<MemberBalance>;
  getAllMemberBalances(
    groupId: string,
    memberIds: string[],
  ): Promise<Record<string, MemberBalance>>;
}
