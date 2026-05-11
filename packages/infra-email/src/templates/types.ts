import type { BillingBeginningData } from "./billing-beginning";
import type { BillingMidMonthData } from "./billing-mid-month";
import type { BillingEndMonthData } from "./billing-end-month";
import type { InvitationEmailData } from "./invitation";

export const EMAIL_TEMPLATE_VALUES = {
  BILLING_BEGINNING: "BILLING_BEGINNING",
  BILLING_MID_MONTH: "BILLING_MID_MONTH",
  BILLING_END_MONTH: "BILLING_END_MONTH",
  INVITATION: "INVITATION",
} as const;

export type EmailTemplate = (typeof EMAIL_TEMPLATE_VALUES)[keyof typeof EMAIL_TEMPLATE_VALUES];

export type TemplateDataMap = {
  [EMAIL_TEMPLATE_VALUES.BILLING_BEGINNING]: BillingBeginningData;
  [EMAIL_TEMPLATE_VALUES.BILLING_MID_MONTH]: BillingMidMonthData;
  [EMAIL_TEMPLATE_VALUES.BILLING_END_MONTH]: BillingEndMonthData;
  [EMAIL_TEMPLATE_VALUES.INVITATION]: InvitationEmailData;
};
