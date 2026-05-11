export interface BillingMidMonthData {
  userName: string;
  month: string;
  pendingBills: { name: string; amount: number; currency: string; dueDay: number }[];
  paidCount: number;
  appUrl: string;
}

function fmt(amount: number): string {
  return (amount / 100).toFixed(2);
}

export function billingMidMonthEmail(data: BillingMidMonthData): {
  subject: string;
  html: string;
  text: string;
} {
  const pendingCount = data.pendingBills.length;
  const subject = `${pendingCount} bill(s) still pending in ${data.month}`;

  const billRows = data.pendingBills
    .map(
      (b) =>
        `<tr><td>${b.name}</td><td>Day ${b.dueDay}</td><td>${b.currency} ${fmt(b.amount)}</td></tr>`,
    )
    .join("\n");

  const paidNote =
    data.paidCount > 0 ? `<p>You've already paid ${data.paidCount} bill(s) — great job!</p>` : "";

  const html = `<p>Hi ${data.userName},</p>
<p>You have <strong>${pendingCount} bill(s)</strong> still pending in ${data.month}.</p>
${paidNote}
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

  const paidText =
    data.paidCount > 0 ? `\n\nYou've already paid ${data.paidCount} bill(s) — great job!` : "";

  const text = `Hi ${data.userName},

You have ${pendingCount} bill(s) still pending in ${data.month}.${paidText}

${textLines}

View in Rakoi: ${data.appUrl}/wallet`;

  return { subject, html, text };
}
