import type { Settlement } from "../types/entities";

export interface ISettlementRepository {
  create(data: {
    groupId: string;
    fromUserId: string;
    toUserId: string;
    amount: number;
  }): Promise<Settlement>;
  findByGroupId(groupId: string): Promise<
    {
      id: string;
      fromUserId: string;
      toUserId: string;
      amount: number;
      createdAt: Date;
    }[]
  >;
}
