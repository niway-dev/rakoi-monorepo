import { Layer } from "effect";
import {
  MemberRepo,
  PaymentRepo,
  SettlementRepo,
  GroupRepo,
  NotificationRepo,
  ExpenseRepo,
  BillingPeriodRepo,
  RecurringConfigRepo,
} from "@rakoi/application/services";
import {
  GroupMemberRepository,
  PaymentRepository,
  SettlementRepository,
  GroupRepository,
  NotificationRepository,
  ExpenseRepository,
  BillingPeriodRepository,
  RecurringConfigRepository,
} from "./repositories";
import type { DatabaseClient } from "./client";

export const MemberRepoLive = (db: DatabaseClient): Layer.Layer<MemberRepo> =>
  Layer.succeed(MemberRepo, new GroupMemberRepository(db));

export const PaymentRepoLive = (db: DatabaseClient): Layer.Layer<PaymentRepo> =>
  Layer.succeed(PaymentRepo, new PaymentRepository(db));

export const SettlementRepoLive = (db: DatabaseClient): Layer.Layer<SettlementRepo> =>
  Layer.succeed(SettlementRepo, new SettlementRepository(db));

export const GroupRepoLive = (db: DatabaseClient): Layer.Layer<GroupRepo> =>
  Layer.succeed(GroupRepo, new GroupRepository(db));

export const NotificationRepoLive = (db: DatabaseClient): Layer.Layer<NotificationRepo> =>
  Layer.succeed(NotificationRepo, new NotificationRepository(db));

export const ExpenseRepoLive = (db: DatabaseClient): Layer.Layer<ExpenseRepo> =>
  Layer.succeed(ExpenseRepo, new ExpenseRepository(db));

export const BillingPeriodRepoLive = (db: DatabaseClient): Layer.Layer<BillingPeriodRepo> =>
  Layer.succeed(BillingPeriodRepo, new BillingPeriodRepository(db));

export const RecurringConfigRepoLive = (db: DatabaseClient): Layer.Layer<RecurringConfigRepo> =>
  Layer.succeed(RecurringConfigRepo, new RecurringConfigRepository(db));
