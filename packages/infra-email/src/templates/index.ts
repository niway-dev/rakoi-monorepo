import type { JSX } from "react";
import { BillingBeginningEmail } from "./billing-beginning";
import { BillingMidMonthEmail } from "./billing-mid-month";
import { BillingEndMonthEmail } from "./billing-end-month";
import { InvitationEmail } from "./invitation";
import { formatBillTotals } from "./utils";
import { EMAIL_TEMPLATE_VALUES, type EmailTemplate, type TemplateDataMap } from "./types";

export const EmailTemplateMap: {
  [K in EmailTemplate]: {
    subject: (data: TemplateDataMap[K]) => string;
    component: (data: TemplateDataMap[K]) => JSX.Element;
  };
} = {
  [EMAIL_TEMPLATE_VALUES.BILLING_BEGINNING]: {
    subject: (d) => `Your bills for ${d.month} — ${formatBillTotals(d.totals)}`,
    component: BillingBeginningEmail,
  },
  [EMAIL_TEMPLATE_VALUES.BILLING_MID_MONTH]: {
    subject: (d) => `${d.pendingBills.length} bill(s) still pending in ${d.month}`,
    component: BillingMidMonthEmail,
  },
  [EMAIL_TEMPLATE_VALUES.BILLING_END_MONTH]: {
    subject: (d) => `Don't forget — ${d.pendingBills.length} bill(s) due in ${d.daysLeft} days`,
    component: BillingEndMonthEmail,
  },
  [EMAIL_TEMPLATE_VALUES.INVITATION]: {
    subject: (d) => `Has sido invitado a ${d.condominiumName}`,
    component: InvitationEmail,
  },
};

export { EMAIL_TEMPLATE_VALUES, type EmailTemplate, type TemplateDataMap };
