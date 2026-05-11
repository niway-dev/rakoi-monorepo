import { fmt, renderBillRows, renderBillLines } from "./utils";
import type { BillItem } from "./utils";

export interface BillingBeginningData {
  userName: string;
  month: string;
  bills: BillItem[];
  totalAmount: number;
  currency: string;
  appUrl: string;
}

export function billingBeginningEmail(data: BillingBeginningData): {
  subject: string;
  html: string;
  text: string;
} {
  const totalFormatted = fmt(data.totalAmount);
  const subject = `Your bills for ${data.month} — ${data.currency} ${totalFormatted}`;

  const html = `<p>Hi ${data.userName},</p>
<p>Here are your bills for <strong>${data.month}</strong>:</p>
<table>
  <thead><tr><th>Bill</th><th>Due</th><th>Amount</th></tr></thead>
  <tbody>
    ${renderBillRows(data.bills)}
  </tbody>
</table>
<p><strong>Total: ${data.currency} ${totalFormatted}</strong></p>
<p><a href="${data.appUrl}/wallet">View in Rakoi</a></p>`;

  const text = `Hi ${data.userName},

Here are your bills for ${data.month}:

${renderBillLines(data.bills)}

Total: ${data.currency} ${totalFormatted}

View in Rakoi: ${data.appUrl}/wallet`;

  return { subject, html, text };
}
