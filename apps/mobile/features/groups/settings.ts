import type { GroupDetail } from "@/features/expenses/types";
import type { Catalog } from "@/i18n";
import { formatAmount } from "@/lib/format";
import { listAll, shortNames } from "@/lib/names";
import { groupCurrencyBalances } from "./net-summary";

/** What deleting the group leaves unpaid between you and the others, if anything. */
export function deleteGroupBody(
  group: Pick<GroupDetail, "currencyCode" | "userBalance" | "balancesByCurrency">,
  t: Catalog,
): string {
  const balances = groupCurrencyBalances({
    currencyCode: group.currencyCode,
    userBalance: group.userBalance ?? 0,
    userBalancesByCurrency: group.balancesByCurrency,
  });
  // One figure per currency: adding them would show an amount nobody owes.
  const amounts = (sign: 1 | -1) =>
    listAll(
      balances
        .filter((balance) => balance.amountMinor * sign > 0)
        .map((balance) => formatAmount(Math.abs(balance.amountMinor), balance.currency)),
      t,
    );
  const owed = amounts(1);
  const owes = amounts(-1);
  if (owed && owes) return t.groupSettings.openBoth(owed, owes);
  if (owed) return t.groupSettings.openOwed(owed);
  if (owes) return t.groupSettings.openOwes(owes);
  return t.groupSettings.nothingOpen;
}

/**
 * The body that renames a group, or nothing when the name did not change. The
 * API asks for the category too, so the stored one goes back as it is.
 */
export function groupUpdate(
  stored: { name: string; category: string },
  typedName: string,
): { name: string; category: string } | null {
  const name = typedName.trim();
  return name === stored.name.trim() ? null : { name, category: stored.category };
}

/** Everyone in the group, you included, under the "Personas" row. */
export function peopleCaption(members: { id: string; displayName: string }[], t: Catalog): string {
  // No current member, so nobody turns into "Tú".
  const names = shortNames(members, "", t);
  return listAll(
    members.map((member) => names[member.id]!),
    t,
  );
}
