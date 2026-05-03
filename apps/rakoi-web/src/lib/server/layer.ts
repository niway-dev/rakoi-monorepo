import { Layer } from "effect";
import { createDatabaseClient } from "@rakoi/infra-db/client";
import {
  MemberRepoLive,
  PaymentRepoLive,
  SettlementRepoLive,
  GroupRepoLive,
  GroupInviteRepoLive,
  NotificationRepoLive,
  ExpenseRepoLive,
  BalanceRepoLive,
  BillingPeriodRepoLive,
  RecurringConfigRepoLive,
} from "@rakoi/infra-db/layers";

type DatabaseClient = ReturnType<typeof createDatabaseClient>;

export const createAppLayer = (db: DatabaseClient) =>
  Layer.mergeAll(
    MemberRepoLive(db),
    PaymentRepoLive(db),
    SettlementRepoLive(db),
    GroupRepoLive(db),
    GroupInviteRepoLive(db),
    NotificationRepoLive(db),
    ExpenseRepoLive(db),
    BalanceRepoLive(db),
    BillingPeriodRepoLive(db),
    RecurringConfigRepoLive(db),
  );
