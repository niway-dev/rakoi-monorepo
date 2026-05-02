import { Context } from "effect";
import type {
  IGroupMemberRepository,
  IPaymentRepository,
  ISettlementRepository,
  IGroupRepository,
  INotificationRepository,
  IExpenseRepository,
  IBillingPeriodRepository,
  IRecurringConfigRepository,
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

export class NotificationRepo extends Context.Service<NotificationRepo, INotificationRepository>()(
  "@rakoi/NotificationRepo",
) {}

export class ExpenseRepo extends Context.Service<ExpenseRepo, IExpenseRepository>()(
  "@rakoi/ExpenseRepo",
) {}

export class BillingPeriodRepo extends Context.Service<
  BillingPeriodRepo,
  IBillingPeriodRepository
>()("@rakoi/BillingPeriodRepo") {}

export class RecurringConfigRepo extends Context.Service<
  RecurringConfigRepo,
  IRecurringConfigRepository
>()("@rakoi/RecurringConfigRepo") {}
