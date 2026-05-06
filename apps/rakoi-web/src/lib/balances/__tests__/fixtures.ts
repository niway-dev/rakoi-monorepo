import type {
  ExpenseRow,
  MemberBreakdown,
  SimplifiedDebt,
} from "@/server-functions/get-group-balances";

export const ANA = "m-ana";
export const BETO = "m-beto";
export const CRIS = "m-cris";
export const DANI = "m-dani";

export const NAMES: Record<string, string> = {
  [ANA]: "Ana",
  [BETO]: "Beto",
  [CRIS]: "Cris",
  [DANI]: "Dani",
};

const exp = (
  id: string,
  description: string,
  amount: number,
  payerId: string,
  splits: Array<[string, number]>,
): ExpenseRow => ({
  id,
  description,
  amount,
  splitType: "equal",
  createdAt: new Date(`2026-04-${id.slice(1).padStart(2, "0")}T12:00:00Z`),
  paidBy: [{ memberId: payerId, displayName: NAMES[payerId]!, amount }],
  splits: splits.map(([memberId, amt]) => ({
    memberId,
    displayName: NAMES[memberId]!,
    amount: amt,
    extraAmount: 0,
  })),
});

// Amounts in centimos. The spec uses S/ amounts; here ×100.
export const EXPENSES: ExpenseRow[] = [
  exp("e1", "Pizza", 8000, ANA, [
    [ANA, 2000],
    [BETO, 2000],
    [CRIS, 2000],
    [DANI, 2000],
  ]),
  exp("e2", "Taxi", 6000, BETO, [
    [ANA, 1500],
    [BETO, 1500],
    [CRIS, 1500],
    [DANI, 1500],
  ]),
  exp("e3", "Cervezas", 6000, CRIS, [
    [ANA, 2000],
    [BETO, 2000],
    [CRIS, 2000],
  ]),
  exp("e4", "Hostal", 20000, DANI, [
    [ANA, 5000],
    [BETO, 5000],
    [CRIS, 5000],
    [DANI, 5000],
  ]),
  exp("e5", "Desayuno", 4800, ANA, [
    [ANA, 1600],
    [BETO, 1600],
    [DANI, 1600],
  ]),
  exp("e6", "Heladería", 3000, BETO, [
    [CRIS, 1500],
    [DANI, 1500],
  ]),
];

export const MEMBER_BREAKDOWN: MemberBreakdown[] = [
  {
    memberId: ANA,
    displayName: "Ana",
    isOffline: false,
    totalPaid: 12800,
    totalOwed: 12100,
    totalSent: 0,
    totalReceived: 0,
    balance: 700,
  },
  {
    memberId: BETO,
    displayName: "Beto",
    isOffline: false,
    totalPaid: 9000,
    totalOwed: 12100,
    totalSent: 0,
    totalReceived: 0,
    balance: -3100,
  },
  {
    memberId: CRIS,
    displayName: "Cris",
    isOffline: false,
    totalPaid: 6000,
    totalOwed: 12000,
    totalSent: 0,
    totalReceived: 0,
    balance: -6000,
  },
  {
    memberId: DANI,
    displayName: "Dani",
    isOffline: false,
    totalPaid: 20000,
    totalOwed: 11600,
    totalSent: 0,
    totalReceived: 0,
    balance: 8400,
  },
];

// Matches the existing backend min-transfers algorithm output for these balances.
export const SIMPLIFIED_DEBTS: SimplifiedDebt[] = [
  { fromMemberId: CRIS, fromName: "Cris", toMemberId: DANI, toName: "Dani", amount: 6000 },
  { fromMemberId: BETO, fromName: "Beto", toMemberId: DANI, toName: "Dani", amount: 2400 },
  { fromMemberId: BETO, fromName: "Beto", toMemberId: ANA, toName: "Ana", amount: 700 },
];
