import type { CurrencySums } from "../balances/currency-balances";
import type { MemberBalance } from "../types/entities";

export interface IBalanceRepository {
  getMemberBalance(groupId: string, memberId: string): Promise<MemberBalance>;
  getAllMemberBalances(
    groupId: string,
    memberIds: string[],
  ): Promise<Record<string, MemberBalance>>;
  /** Each member's balance in each of their groups, also split by currency. */
  getBalancesForMembers(
    entries: { groupId: string; memberId: string }[],
  ): Promise<Record<string, MemberBalance & { byCurrency: CurrencySums[] }>>;
}
