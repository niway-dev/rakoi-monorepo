/**
 * Pull-to-refresh and retry refetch the screen's data and the latest rates
 * together, so a retry after a rates failure can convert the totals again.
 */
export function refreshWithRates(
  refetchData: () => Promise<unknown>,
  refetchRates: () => Promise<unknown>,
): Promise<unknown[]> {
  return Promise.all([refetchData(), refetchRates()]);
}
