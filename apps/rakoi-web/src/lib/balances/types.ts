// apps/rakoi-web/src/lib/balances/types.ts
import type {
  ExpenseRow,
  MemberBreakdown,
  SimplifiedDebt,
} from "@/server-functions/get-group-balances";

export type { ExpenseRow, MemberBreakdown, SimplifiedDebt };

export type PairDebt = {
  id: string;
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  netAmount: number;
  rawForward: number;
  rawReverse: number;
};

export type ChainRow =
  | {
      kind: "charge";
      expenseId: string;
      description: string;
      expenseTotal: number;
      payerId: string;
      payerName: string;
      payerAmount: number;
      share: number;
    }
  | {
      kind: "credit";
      expenseId: string;
      description: string;
      expenseTotal: number;
      payerId: string;
      payerName: string;
      payerAmount: number;
      share: number;
    };

export type ConsolidationComponent = {
  pairDebt: PairDebt;
  amountAbsorbed: number;
  isDirect: boolean;
};

export type ConsolidationEntry = {
  simplifiedDebtId: string;
  components: ConsolidationComponent[];
};

export function pairDebtId(debtorId: string, creditorId: string): string {
  return `pair-${debtorId}-${creditorId}`;
}

export function simplifiedDebtId(fromMemberId: string, toMemberId: string): string {
  return `simp-${fromMemberId}-${toMemberId}`;
}
