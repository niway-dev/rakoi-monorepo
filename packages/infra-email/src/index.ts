export type { IEmailProvider, EmailMessage } from "./providers/email-provider.interface";
export { ResendEmailProvider } from "./providers/resend.provider";
export { EmailService } from "./email-service";

export type { BillItem } from "./templates/utils";

export { EmailTemplateMap, EMAIL_TEMPLATE_VALUES } from "./templates/index";
export type { EmailTemplate, TemplateDataMap } from "./templates/types";

export { BillingBeginningEmail } from "./templates/billing-beginning";
export type { BillingBeginningData } from "./templates/billing-beginning";

export { BillingMidMonthEmail } from "./templates/billing-mid-month";
export type { BillingMidMonthData } from "./templates/billing-mid-month";

export { BillingEndMonthEmail } from "./templates/billing-end-month";
export type { BillingEndMonthData } from "./templates/billing-end-month";

export { InvitationEmail } from "./templates/invitation";
export type { InvitationEmailData } from "./templates/invitation";
