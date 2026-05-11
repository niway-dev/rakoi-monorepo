export interface BillingBeginningData {
  userName: string;
  month: string;
  bills: { name: string; amount: number; currency: string; dueDay: number }[];
  totalAmount: number;
  currency: string;
  appUrl: string;
}

function fmt(amount: number): string {
  return (amount / 100).toFixed(2);
}

export function billingBeginningEmail(data: BillingBeginningData): {
  subject: string;
  html: string;
  text: string;
} {
  const totalFormatted = fmt(data.totalAmount);
  const subject = `Your bills for ${data.month} — ${data.currency} ${totalFormatted}`;

  const billRows = data.bills
    .map(
      (b) =>
        `<tr><td>${b.name}</td><td>Day ${b.dueDay}</td><td>${b.currency} ${fmt(b.amount)}</td></tr>`,
    )
    .join("\n");

  const html = `<p>Hi ${data.userName},</p>
<p>Here are your bills for <strong>${data.month}</strong>:</p>
<table>
  <thead><tr><th>Bill</th><th>Due</th><th>Amount</th></tr></thead>
  <tbody>
    ${billRows}
  </tbody>
</table>
<p><strong>Total: ${data.currency} ${totalFormatted}</strong></p>
<p><a href="${data.appUrl}/wallet">View in Rakoi</a></p>`;

  const textLines = data.bills
    .map((b) => `- ${b.name}: ${b.currency} ${fmt(b.amount)} (due day ${b.dueDay})`)
    .join("\n");

  const text = `Hi ${data.userName},

Here are your bills for ${data.month}:

${textLines}

Total: ${data.currency} ${totalFormatted}

View in Rakoi: ${data.appUrl}/wallet`;

  return { subject, html, text };
}
