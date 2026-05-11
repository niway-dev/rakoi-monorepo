export interface BillingEndMonthData {
  userName: string;
  month: string;
  pendingBills: { name: string; amount: number; currency: string; dueDay: number }[];
  daysLeft: number;
  appUrl: string;
}

function fmt(amount: number): string {
  return (amount / 100).toFixed(2);
}

export function billingEndMonthEmail(data: BillingEndMonthData): {
  subject: string;
  html: string;
  text: string;
} {
  const pendingCount = data.pendingBills.length;
  const subject = `Don't forget — ${pendingCount} bill(s) due in ${data.daysLeft} days`;

  const billRows = data.pendingBills
    .map(
      (b) =>
        `<tr><td>${b.name}</td><td>Day ${b.dueDay}</td><td>${b.currency} ${fmt(b.amount)}</td></tr>`,
    )
    .join("\n");

  const html = `<p>Hi ${data.userName},</p>
<p>The month is almost over — only <strong>${data.daysLeft} days left</strong>.</p>
<p>You still have ${pendingCount} unpaid bill(s):</p>
<table>
  <thead><tr><th>Bill</th><th>Due</th><th>Amount</th></tr></thead>
  <tbody>
    ${billRows}
  </tbody>
</table>
<p><a href="${data.appUrl}/wallet">View in Rakoi</a></p>`;

  const textLines = data.pendingBills
    .map((b) => `- ${b.name}: ${b.currency} ${fmt(b.amount)} (due day ${b.dueDay})`)
    .join("\n");

  const text = `Hi ${data.userName},

The month is almost over — only ${data.daysLeft} days left.

You still have ${pendingCount} unpaid bill(s):

${textLines}

View in Rakoi: ${data.appUrl}/wallet`;

  return { subject, html, text };
}
