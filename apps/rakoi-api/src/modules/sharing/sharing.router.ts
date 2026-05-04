import { implement, ORPCError } from "@orpc/server";
import { sharingContract } from "@rakoi/api-contract";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  GroupRepository,
  GroupMemberRepository,
  BalanceRepository,
  ShareSummaryRepository,
} from "@rakoi/infra-db/repositories";
import { generateInviteCode } from "@rakoi/domain/constants";
import { authMiddleware } from "../../middleware/auth";
import { env } from "../../env";

const db = createDatabaseClient(env.DATABASE_URL);
const groupRepo = new GroupRepository(db);
const memberRepo = new GroupMemberRepository(db);
const balanceRepo = new BalanceRepository(db);
const shareSummaryRepo = new ShareSummaryRepository(db);

function generateSlug(groupName: string): string {
  const base = groupName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 30);
  return `${base}-${generateInviteCode().toLowerCase()}`;
}

function computeSimplifiedDebts(
  members: Array<{ member_id: string; display_name: string; balance: number }>,
  nameMap: Record<string, string>,
) {
  const debtors: { memberId: string; amount: number }[] = [];
  const creditors: { memberId: string; amount: number }[] = [];
  for (const m of members) {
    if (m.balance < 0) debtors.push({ memberId: m.member_id, amount: Math.abs(m.balance) });
    else if (m.balance > 0) creditors.push({ memberId: m.member_id, amount: m.balance });
  }
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);
  const settlements: Array<{
    from_member_id: string;
    from_name: string;
    to_member_id: string;
    to_name: string;
    amount: number;
  }> = [];
  let i = 0,
    j = 0;
  while (i < debtors.length && j < creditors.length) {
    const transfer = Math.min(debtors[i]!.amount, creditors[j]!.amount);
    if (transfer > 0) {
      settlements.push({
        from_member_id: debtors[i]!.memberId,
        from_name: nameMap[debtors[i]!.memberId] ?? "Unknown",
        to_member_id: creditors[j]!.memberId,
        to_name: nameMap[creditors[j]!.memberId] ?? "Unknown",
        amount: transfer,
      });
    }
    debtors[i]!.amount -= transfer;
    creditors[j]!.amount -= transfer;
    if (debtors[i]!.amount === 0) i++;
    if (creditors[j]!.amount === 0) j++;
  }
  return settlements;
}

const impl = implement(sharingContract).$context<{ headers: Headers }>();

export const sharingRouter = impl.router({
  generateShareSummary: impl.generateShareSummary
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const userId = context.user.id;
      const { groupId } = input;

      const membership = await memberRepo.verifyActiveMembership(groupId, userId);
      if (!membership) throw new ORPCError("FORBIDDEN", { message: "Not a member of this group" });

      const group = await groupRepo.findById(groupId);
      if (!group) throw new ORPCError("NOT_FOUND", { message: "Group not found" });

      const activeMembers = await memberRepo.getActiveMembers(groupId);
      const memberIds = activeMembers.map((m) => m.memberId);
      const balances = await balanceRepo.getAllMemberBalances(groupId, memberIds);

      const memberSnapshots = activeMembers.map((m) => {
        const bal = balances[m.memberId]!;
        return {
          member_id: m.memberId,
          display_name: m.displayName,
          is_offline: m.isOffline,
          total_paid: bal.totalPaid,
          total_owed: bal.totalOwed,
          balance: bal.balance,
        };
      });

      const nameMap = Object.fromEntries(memberSnapshots.map((m) => [m.member_id, m.display_name]));
      const settlements = computeSimplifiedDebts(memberSnapshots, nameMap);
      const totalExpenses = memberSnapshots.reduce((sum, m) => sum + m.total_paid, 0);

      const snapshot = JSON.stringify({
        group_name: group.name,
        currency: group.currencyCode,
        total_expenses: totalExpenses,
        members: memberSnapshots,
        settlements,
        generated_at: new Date().toISOString(),
      });

      const existing = await shareSummaryRepo.findActiveByGroupId(groupId);
      if (existing) {
        await shareSummaryRepo.updateSnapshot(existing.id, snapshot);
        return { data: { slug: existing.slug }, error: null };
      }

      const slug = generateSlug(group.name);
      const summary = await shareSummaryRepo.create({ groupId, createdBy: userId, slug, snapshot });
      return { data: { slug: summary.slug }, error: null };
    }),

  // PUBLIC endpoint — NO authMiddleware
  getShareSummary: impl.getShareSummary.handler(async ({ input }) => {
    try {
      const summary = await shareSummaryRepo.findBySlug(input.slug);
      if (!summary) throw new ORPCError("NOT_FOUND", { message: "Summary not found" });
      await shareSummaryRepo.incrementViewCount(summary.id);
      return {
        data: {
          slug: summary.slug,
          snapshot: summary.snapshot,
          viewCount: summary.viewCount + 1,
          createdAt: summary.createdAt,
        },
        error: null,
      };
    } catch (e) {
      if (e instanceof ORPCError) throw e;
      throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Failed to load summary" });
    }
  }),

  getGroupShareLink: impl.getGroupShareLink
    .use(authMiddleware)
    .handler(async ({ input, context }) => {
      const membership = await memberRepo.verifyActiveMembership(input.groupId, context.user.id);
      if (!membership) throw new ORPCError("FORBIDDEN", { message: "Not a member" });
      const existing = await shareSummaryRepo.findActiveByGroupId(input.groupId);
      return { data: { slug: existing?.slug ?? null }, error: null };
    }),
});
