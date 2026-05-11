export interface BillItem {
  name: string;
  amount: number;
  currency: string;
  dueDay: number;
}

export function fmt(amount: number): string {
  return (amount / 100).toFixed(2);
}
