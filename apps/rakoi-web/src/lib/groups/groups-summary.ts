export type GroupBalanceLike = { userBalance: number };

export type GroupsSummary = {
  youOwe: number;
  owedToYou: number;
  oweGroups: number;
  owedGroups: number;
  settledGroups: number;
  totalGroups: number;
};

export function computeGroupsSummary(groups: readonly GroupBalanceLike[]): GroupsSummary {
  let youOwe = 0;
  let owedToYou = 0;
  let oweGroups = 0;
  let owedGroups = 0;
  let settledGroups = 0;
  for (const g of groups) {
    if (g.userBalance > 0) {
      owedToYou += g.userBalance;
      owedGroups++;
    } else if (g.userBalance < 0) {
      youOwe += -g.userBalance;
      oweGroups++;
    } else {
      settledGroups++;
    }
  }
  return { youOwe, owedToYou, oweGroups, owedGroups, settledGroups, totalGroups: groups.length };
}
