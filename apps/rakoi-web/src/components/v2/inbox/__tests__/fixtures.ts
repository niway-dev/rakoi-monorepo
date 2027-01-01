import type { BalancesData, FriendRequestRow, PaymentRow } from "@rakoi/api-contract";
import { makeGroup, makeMember } from "@rakoi/domain/testing";
import { balances, payment, settlement } from "../../group/settle-up/__tests__/fixtures";
import type { InboxGroup, InboxInput } from "../inbox-model";

/* The domain builders make the people and groups; these turn them into the
   shapes the API sends. */

export const person = (id: string, displayName: string, isOffline = false) =>
  makeMember({ id, displayName, isOffline });

export const ME = person("me", "Andrea Salas");
export const LUCIA = person("lucia", "Lucía Tapia");
export const MATEO = person("mateo", "Mateo Paz");
export const RENZO = person("renzo", "Renzo Díaz");

type GroupMember = ReturnType<typeof makeMember>;
type Debt = [from: GroupMember, to: GroupMember, amountMinor: number, currency?: string];
type Payment = { from: GroupMember; to: GroupMember; currency?: string } & Partial<PaymentRow>;

/**
 * A group with its balances as the API works them out: what each person's
 * debts add up to in each currency, without the zeros.
 */
export function inboxGroup(
  id: string,
  name: string,
  {
    people = [ME, LUCIA, MATEO, RENZO],
    debts = [],
    payments = [],
  }: { people?: GroupMember[]; debts?: Debt[]; payments?: Payment[] } = {},
): InboxGroup {
  const group = makeGroup({ id, name });
  const currencies = [...new Set(debts.map(([, , , currency]) => currency ?? "PEN"))];
  const net = (memberId: string, currency: string) =>
    debts
      .filter((debt) => (debt[3] ?? "PEN") === currency)
      .reduce(
        (total, [from, to, amount]) =>
          total + (to.id === memberId ? amount : 0) - (from.id === memberId ? amount : 0),
        0,
      );

  const data: BalancesData = balances({
    currentMemberId: ME.id,
    currencyCode: group.currencyCode,
    memberBreakdown: people.map((member) => ({
      memberId: member.id,
      displayName: member.displayName,
      isOffline: member.isOffline,
      totalPaid: 0,
      totalOwed: 0,
      totalSent: 0,
      totalReceived: 0,
      balance: net(member.id, group.currencyCode),
    })),
    balancesByCurrency: currencies.flatMap((currency) =>
      people
        .map((member) => ({
          memberId: member.id,
          currency,
          amountMinor: net(member.id, currency),
        }))
        .filter((row) => row.amountMinor !== 0),
    ),
    simplifiedDebtsByCurrency: debts.map(([from, to, amountMinor, currency = "PEN"]) => ({
      fromMemberId: from.id,
      fromName: from.displayName,
      toMemberId: to.id,
      toName: to.displayName,
      currency,
      amountMinor,
    })),
    settlements: payments.map(({ from, to, currency = "PEN", ...row }, index) =>
      settlement(`s-${id}-${index}`, from.id, to.id, {
        debtorName: from.displayName,
        creditorName: to.displayName,
        fromCurrency: currency,
        payments: [
          payment(row.id ?? `p-${id}-${index}`, {
            submittedBy: from.id,
            submitterName: from.displayName,
            ...row,
          }),
        ],
      }),
    ),
  });

  return { id: group.id, name: group.name, balances: data };
}

export const request = (
  friendshipId: string,
  overrides: Partial<FriendRequestRow> = {},
): FriendRequestRow => ({
  friendshipId,
  userId: `u-${friendshipId}`,
  name: "Carla Vega",
  email: "carla@example.com",
  image: null,
  createdAt: "2026-12-30T17:00:00.000Z",
  ...overrides,
});

export const input = (overrides: Partial<InboxInput> = {}): InboxInput => ({
  groups: [],
  pendingBills: [],
  bills: [],
  requests: [],
  ...overrides,
});
