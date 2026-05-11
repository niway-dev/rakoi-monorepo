export interface BillItem {
  name: string;
  amount: number;
  currency: string;
  dueDay: number;
}

export function fmt(amount: number): string {
  return (amount / 100).toFixed(2);
}

export function renderBillRows(bills: BillItem[]): string {
  return bills
    .map(
      (b) =>
        `<tr><td>${b.name}</td><td>Day ${b.dueDay}</td><td>${b.currency} ${fmt(b.amount)}</td></tr>`,
    )
    .join("\n");
}

export function renderBillLines(bills: BillItem[]): string {
  return bills
    .map((b) => `- ${b.name}: ${b.currency} ${fmt(b.amount)} (due day ${b.dueDay})`)
    .join("\n");
}
