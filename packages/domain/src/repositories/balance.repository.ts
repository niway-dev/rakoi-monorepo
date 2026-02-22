import type { MemberBalance } from "../types/entities";

export interface IBalanceRepository {
  getUserBalance(groupId: string, userId: string): Promise<MemberBalance>;
  getMemberBalances(
    groupId: string,
    memberUserIds: string[],
  ): Promise<Record<string, MemberBalance>>;
}
