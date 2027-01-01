import { Layer } from "effect";
import {
  MemberRepo,
  PaymentRepo,
  SettlementRepo,
  GroupRepo,
  GroupInviteRepo,
  NotificationRepo,
  ExpenseRepo,
  BalanceRepo,
  BillingPeriodRepo,
  RecurringConfigRepo,
  RecurringCycleRepo,
  LedgerEntryRepo,
  RecurringBillRepo,
  FriendshipRepo,
  ExchangeRateRepo,
} from "@rakoi/application/services";
import {
  GroupMemberRepository,
  PaymentRepository,
  SettlementRepository,
  GroupRepository,
  GroupInviteRepository,
  NotificationRepository,
  ExpenseRepository,
  BalanceRepository,
  BillingPeriodRepository,
  RecurringConfigRepository,
  RecurringCycleRepository,
  LedgerEntryRepository,
  RecurringBillRepository,
  FriendshipRepository,
  ExchangeRateRepository,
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

export const GroupInviteRepoLive = (db: DatabaseClient): Layer.Layer<GroupInviteRepo> =>
  Layer.succeed(GroupInviteRepo, new GroupInviteRepository(db));

export const NotificationRepoLive = (db: DatabaseClient): Layer.Layer<NotificationRepo> =>
  Layer.succeed(NotificationRepo, new NotificationRepository(db));

export const ExpenseRepoLive = (db: DatabaseClient): Layer.Layer<ExpenseRepo> =>
  Layer.succeed(ExpenseRepo, new ExpenseRepository(db));

export const BalanceRepoLive = (db: DatabaseClient): Layer.Layer<BalanceRepo> =>
  Layer.succeed(BalanceRepo, new BalanceRepository(db));

export const BillingPeriodRepoLive = (db: DatabaseClient): Layer.Layer<BillingPeriodRepo> =>
  Layer.succeed(BillingPeriodRepo, new BillingPeriodRepository(db));

export const RecurringConfigRepoLive = (db: DatabaseClient): Layer.Layer<RecurringConfigRepo> =>
  Layer.succeed(RecurringConfigRepo, new RecurringConfigRepository(db));

export const RecurringCycleRepoLive = (db: DatabaseClient): Layer.Layer<RecurringCycleRepo> =>
  Layer.succeed(RecurringCycleRepo, new RecurringCycleRepository(db));

export const LedgerEntryRepoLive = (db: DatabaseClient): Layer.Layer<LedgerEntryRepo> =>
  Layer.succeed(LedgerEntryRepo, new LedgerEntryRepository(db));

export const RecurringBillRepoLive = (db: DatabaseClient): Layer.Layer<RecurringBillRepo> =>
  Layer.succeed(RecurringBillRepo, new RecurringBillRepository(db));

export const FriendshipRepoLive = (db: DatabaseClient): Layer.Layer<FriendshipRepo> =>
  Layer.succeed(FriendshipRepo, new FriendshipRepository(db));

export const ExchangeRateRepoLive = (db: DatabaseClient): Layer.Layer<ExchangeRateRepo> =>
  Layer.succeed(ExchangeRateRepo, new ExchangeRateRepository(db));
