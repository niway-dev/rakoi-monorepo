export type { IEmailProvider, EmailMessage } from "./providers/email-provider.interface";
export { ResendEmailProvider } from "./providers/resend.provider";
export { billingBeginningEmail } from "./templates/billing-beginning";
export type { BillingBeginningData } from "./templates/billing-beginning";
export { billingMidMonthEmail } from "./templates/billing-mid-month";
export type { BillingMidMonthData } from "./templates/billing-mid-month";
export { billingEndMonthEmail } from "./templates/billing-end-month";
export type { BillingEndMonthData } from "./templates/billing-end-month";
export type { BillItem } from "./templates/utils";
