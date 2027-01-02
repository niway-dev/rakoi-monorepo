/** Query keys of the wallet dashboard and mutations. Group expenses invalidate
 * `all` too, because the API copies them into the wallet. */
export const walletKeys = {
  all: ["wallet"] as const,
  dashboard: (month: string) => ["wallet", "dashboard", month] as const,
  bills: ["wallet", "bills"] as const,
  incomeBills: ["wallet", "bills", "income"] as const,
  updateBill: ["wallet", "bills", "update"] as const,
  // Apart from `updateBill`, which drives the switches of Fijos.
  saveBill: ["wallet", "bill", "save"] as const,
  deleteBill: ["wallet", "bill", "delete"] as const,
  groupRecurring: ["wallet", "group-recurring"] as const,
  confirmEntry: ["wallet", "entry", "confirm"] as const,
  unconfirmEntry: ["wallet", "entry", "unconfirm"] as const,
  unskipEntry: ["wallet", "entry", "unskip"] as const,
  skipEntry: ["wallet", "entry", "skip"] as const,
};
