import { Effect, Layer } from "effect";
import { inArray } from "drizzle-orm";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import { RecurringBillRepository } from "@rakoi/infra-db/repositories";
import {
  ExchangeRateRepoLive,
  LedgerEntryRepoLive,
  RecurringBillRepoLive,
} from "@rakoi/infra-db/layers";
import { userTable } from "@rakoi/infra-db/schemas";
import { ensureMonthlyBillEntries } from "@rakoi/application/wallet";
import { refreshExchangeRates } from "@rakoi/application/rates";
import { RateSource } from "@rakoi/application/services";
import { EmailService, ResendEmailProvider, EMAIL_TEMPLATE_VALUES } from "@rakoi/infra-email";
import type { EmailTemplate, TemplateDataMap } from "@rakoi/infra-email";
import { FrankfurterRateSource } from "@rakoi/infra-rates";
import type { IRecurringBillRepository } from "@rakoi/domain/repositories";
import { LEDGER_ENTRY_TYPE } from "@rakoi/domain/constants";
import { env } from "../env";
import { runScheduledJobs } from "./scheduled-jobs";

export interface CronDeps {
  now: Date;
  billRepo: IRecurringBillRepository;
  fetchUsers: (userIds: string[]) => Promise<{ id: string; name: string; email: string }[]>;
  sendEmail: <T extends EmailTemplate>(
    template: T,
    to: string,
    data: TemplateDataMap[T],
  ) => Promise<void>;
  ensureEntries: (userId: string, month: string) => Promise<void>;
  appUrl: string;
}

function monthStr(now: Date): string {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

function monthLabel(now: Date): string {
  return now.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

function lastDayOfMonth(now: Date): number {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
}

export async function runBillingCron(deps: CronDeps): Promise<void> {
  const { now, billRepo, fetchUsers, sendEmail, ensureEntries, appUrl } = deps;
  const today = now.getUTCDate();
  const lastDay = lastDayOfMonth(now);
  const month = monthStr(now);
  const label = monthLabel(now);

  const isDay1 = today === 1;
  const isDay15 = today === 15;
  const isEndOfMonth = today === lastDay - 3;

  if (!isDay1 && !isDay15 && !isEndOfMonth) return;

  let activeUserIds: string[];
  try {
    activeUserIds = await billRepo.findAllActiveUserIds();
  } catch (err) {
    console.error("[billing-cron] Failed to fetch active user IDs:", err);
    return;
  }

  if (activeUserIds.length === 0) return;

  const fetchedUsers = await fetchUsers(activeUserIds);

  if (isDay1) {
    const userMap = new Map(fetchedUsers.map((u) => [u.id, u]));
    for (const userId of activeUserIds) {
      try {
        await ensureEntries(userId, month);
        const user = userMap.get(userId);
        if (!user) continue;
        const activeBills = await billRepo.findActiveBillsByUserId(userId, {
          type: LEDGER_ENTRY_TYPE.EXPENSE,
        });
        if (activeBills.length === 0) continue;
        const totalsByCurrency = new Map<string, number>();
        for (const bill of activeBills) {
          totalsByCurrency.set(
            bill.currency,
            (totalsByCurrency.get(bill.currency) ?? 0) + bill.amount,
          );
        }
        await sendEmail(EMAIL_TEMPLATE_VALUES.BILLING_BEGINNING, user.email, {
          userName: user.name,
          month: label,
          bills: activeBills.map((b) => ({
            name: b.name,
            amount: b.amount,
            currency: b.currency,
            dueDay: b.dueDayOfMonth,
          })),
          totals: [...totalsByCurrency].map(([currency, amount]) => ({ currency, amount })),
          appUrl,
        });
      } catch (err) {
        console.error(`[billing-cron] Day 1 error for user ${userId}:`, err);
      }
    }
    return;
  }

  for (const user of fetchedUsers) {
    try {
      const pendingCards = await billRepo.findPendingBillCardsForMonth(user.id, month, {
        type: LEDGER_ENTRY_TYPE.EXPENSE,
      });
      if (pendingCards.length === 0) continue;
      const pendingBills = pendingCards.map((c) => ({
        name: c.name,
        amount: c.amount,
        currency: c.currency,
        dueDay: c.dueDate.getUTCDate(),
      }));

      if (isDay15) {
        const activeBills = await billRepo.findActiveBillsByUserId(user.id, {
          type: LEDGER_ENTRY_TYPE.EXPENSE,
        });
        const paidCount = Math.max(0, activeBills.length - pendingCards.length);
        await sendEmail(EMAIL_TEMPLATE_VALUES.BILLING_MID_MONTH, user.email, {
          userName: user.name,
          month: label,
          pendingBills,
          paidCount,
          appUrl,
        });
      } else {
        const daysLeft = lastDay - today;
        await sendEmail(EMAIL_TEMPLATE_VALUES.BILLING_END_MONTH, user.email, {
          userName: user.name,
          month: label,
          pendingBills,
          daysLeft,
          appUrl,
        });
      }
    } catch (err) {
      console.error(`[billing-cron] Error for user ${user.id}:`, err);
    }
  }
}

async function run<T>(effect: Effect.Effect<T, unknown, never>): Promise<T> {
  return Effect.runPromise(effect as Effect.Effect<T, never, never>);
}

export async function handleScheduled(): Promise<void> {
  const db = createDatabaseClient(env.DATABASE_URL);
  const billRepo = new RecurringBillRepository(db);
  const appLayer = Layer.mergeAll(LedgerEntryRepoLive(db), RecurringBillRepoLive(db));
  const ratesLayer = Layer.mergeAll(
    ExchangeRateRepoLive(db),
    Layer.succeed(RateSource, new FrankfurterRateSource()),
  );
  const emailService = new EmailService(
    new ResendEmailProvider(env.RESEND_API_KEY),
    env.RESEND_FROM_EMAIL,
  );

  await runScheduledJobs([
    {
      name: "billing",
      run: () =>
        runBillingCron({
          now: new Date(),
          billRepo,
          fetchUsers: async (userIds) => {
            const rows = await db
              .select({
                id: userTable.id,
                name: userTable.name,
                email: userTable.email,
                emailVerified: userTable.emailVerified,
              })
              .from(userTable)
              .where(inArray(userTable.id, userIds));
            return rows
              .filter((r) => r.emailVerified)
              .map(({ id, name, email }) => ({ id, name, email }));
          },
          sendEmail: emailService.sendEmail.bind(emailService),
          ensureEntries: async (userId, month) => {
            await run(ensureMonthlyBillEntries(userId, month).pipe(Effect.provide(appLayer)));
          },
          appUrl: env.APP_URL,
        }),
    },
    {
      name: "rates",
      run: () => run(refreshExchangeRates().pipe(Effect.provide(ratesLayer))),
    },
  ]);
}
