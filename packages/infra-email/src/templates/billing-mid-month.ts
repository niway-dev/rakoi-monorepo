import { renderBillRows, renderBillLines } from "./utils";
import type { BillItem } from "./utils";

export interface BillingMidMonthData {
  userName: string;
  month: string;
  pendingBills: BillItem[];
  paidCount: number;
  appUrl: string;
}

export function billingMidMonthEmail(data: BillingMidMonthData): {
  subject: string;
  html: string;
  text: string;
} {
  const pendingCount = data.pendingBills.length;
  const subject = `${pendingCount} bill(s) still pending in ${data.month}`;

  const paidNote =
    data.paidCount > 0 ? `<p>You've already paid ${data.paidCount} bill(s) — great job!</p>` : "";

  const html = `<p>Hi ${data.userName},</p>
<p>You have <strong>${pendingCount} bill(s)</strong> still pending in ${data.month}.</p>
${paidNote}
<table>
  <thead><tr><th>Bill</th><th>Due</th><th>Amount</th></tr></thead>
  <tbody>
    ${renderBillRows(data.pendingBills)}
  </tbody>
</table>
<p><a href="${data.appUrl}/wallet">View in Rakoi</a></p>`;

  const paidText =
    data.paidCount > 0 ? `\n\nYou've already paid ${data.paidCount} bill(s) — great job!` : "";

  const text = `Hi ${data.userName},

You have ${pendingCount} bill(s) still pending in ${data.month}.${paidText}

${renderBillLines(data.pendingBills)}

View in Rakoi: ${data.appUrl}/wallet`;

  return { subject, html, text };
}
