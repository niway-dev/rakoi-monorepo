import { renderBillRows, renderBillLines } from "./utils";
import type { BillItem } from "./utils";

export interface BillingEndMonthData {
  userName: string;
  month: string;
  pendingBills: BillItem[];
  daysLeft: number;
  appUrl: string;
}

export function billingEndMonthEmail(data: BillingEndMonthData): {
  subject: string;
  html: string;
  text: string;
} {
  const pendingCount = data.pendingBills.length;
  const subject = `Don't forget — ${pendingCount} bill(s) due in ${data.daysLeft} days`;

  const html = `<p>Hi ${data.userName},</p>
<p>The month is almost over — only <strong>${data.daysLeft} days left</strong>.</p>
<p>You still have ${pendingCount} unpaid bill(s):</p>
<table>
  <thead><tr><th>Bill</th><th>Due</th><th>Amount</th></tr></thead>
  <tbody>
    ${renderBillRows(data.pendingBills)}
  </tbody>
</table>
<p><a href="${data.appUrl}/wallet">View in Rakoi</a></p>`;

  const text = `Hi ${data.userName},

The month is almost over — only ${data.daysLeft} days left.

You still have ${pendingCount} unpaid bill(s):

${renderBillLines(data.pendingBills)}

View in Rakoi: ${data.appUrl}/wallet`;

  return { subject, html, text };
}
