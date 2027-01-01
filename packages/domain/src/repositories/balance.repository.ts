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
  /** Every requested member's per-currency balance, across members of a group. */
  getBalancesByCurrencyForMembers(
    entries: { groupId: string; memberId: string }[],
  ): Promise<{ groupId: string; memberId: string; currency: string; amountMinor: number }[]>;
}
