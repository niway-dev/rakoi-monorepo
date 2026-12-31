/** Wire type mirroring `notifications.contract.ts`. */
export interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string | null;
  /** JSON string whose keys depend on `type`. */
  data: string | null;
  isRead: boolean;
  createdAt: string;
}
