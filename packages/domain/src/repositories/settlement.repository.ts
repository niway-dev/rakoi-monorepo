import type { Settlement } from "../types/entities";

export interface ISettlementRepository {
  create(data: {
    groupId: string;
    fromMemberId: string;
    toMemberId: string;
    amount: number;
    status?: string;
    method?: string;
  }): Promise<Settlement>;
  findByGroupId(groupId: string): Promise<
    {
      id: string;
      fromMemberId: string;
      toMemberId: string;
      amount: number;
      status: string;
      method: string | null;
      createdAt: Date;
    }[]
  >;
  updateStatus(settlementId: string, status: string): Promise<void>;
}
