import { Context } from "effect";
import type {
  IGroupMemberRepository,
  IPaymentRepository,
  ISettlementRepository,
  IGroupRepository,
  IGroupInviteRepository,
  INotificationRepository,
  IExpenseRepository,
  IBalanceRepository,
  IBillingPeriodRepository,
  IRecurringConfigRepository,
  IRecurringCycleRepository,
  ILedgerEntryRepository,
  IRecurringBillRepository,
  IFriendshipRepository,
} from "@rakoi/domain/repositories";

export class MemberRepo extends Context.Service<MemberRepo, IGroupMemberRepository>()(
  "@rakoi/MemberRepo",
) {}

export class PaymentRepo extends Context.Service<PaymentRepo, IPaymentRepository>()(
  "@rakoi/PaymentRepo",
) {}

export class SettlementRepo extends Context.Service<SettlementRepo, ISettlementRepository>()(
  "@rakoi/SettlementRepo",
) {}

export class GroupRepo extends Context.Service<GroupRepo, IGroupRepository>()("@rakoi/GroupRepo") {}

export class GroupInviteRepo extends Context.Service<GroupInviteRepo, IGroupInviteRepository>()(
  "@rakoi/GroupInviteRepo",
) {}

export class NotificationRepo extends Context.Service<NotificationRepo, INotificationRepository>()(
  "@rakoi/NotificationRepo",
) {}

export class ExpenseRepo extends Context.Service<ExpenseRepo, IExpenseRepository>()(
  "@rakoi/ExpenseRepo",
) {}

export class BalanceRepo extends Context.Service<BalanceRepo, IBalanceRepository>()(
  "@rakoi/BalanceRepo",
) {}

export class BillingPeriodRepo extends Context.Service<
  BillingPeriodRepo,
  IBillingPeriodRepository
>()("@rakoi/BillingPeriodRepo") {}

export class RecurringConfigRepo extends Context.Service<
  RecurringConfigRepo,
  IRecurringConfigRepository
>()("@rakoi/RecurringConfigRepo") {}

export class RecurringCycleRepo extends Context.Service<
  RecurringCycleRepo,
  IRecurringCycleRepository
>()("@rakoi/RecurringCycleRepo") {}

export class LedgerEntryRepo extends Context.Service<LedgerEntryRepo, ILedgerEntryRepository>()(
  "@rakoi/LedgerEntryRepo",
) {}

export class RecurringBillRepo extends Context.Service<
  RecurringBillRepo,
  IRecurringBillRepository
>()("@rakoi/RecurringBillRepo") {}

export class FriendshipRepo extends Context.Service<FriendshipRepo, IFriendshipRepository>()(
  "@rakoi/FriendshipRepo",
) {}
