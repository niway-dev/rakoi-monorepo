/** Query keys of the wallet dashboard and mutations. Group expenses invalidate
 * `all` too, because the API copies them into the wallet. */
export const walletKeys = {
  all: ["wallet"] as const,
  dashboard: (month: string) => ["wallet", "dashboard", month] as const,
  bills: ["wallet", "bills"] as const,
  updateBill: ["wallet", "bills", "update"] as const,
  groupRecurring: ["wallet", "group-recurring"] as const,
};
