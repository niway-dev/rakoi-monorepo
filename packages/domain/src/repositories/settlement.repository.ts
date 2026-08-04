import type { Settlement } from "../types/entities";

export interface ISettlementRepository {
  create(data: {
    groupId: string;
    debtorId: string;
    creditorId: string;
    originalAmount: number;
    remainingAmount: number;
    status?: string;
    // Cross-currency (doc 05). Omitted → same-currency (rate NULL). Amounts above
    // are always in `fromCurrency`.
    fromCurrency?: string | null;
    toCurrency?: string | null;
    rate?: string | null;
    rateSource?: string | null;
  }): Promise<Settlement>;
  findById(settlementId: string): Promise<Settlement | null>;
  findByGroupId(groupId: string): Promise<Settlement[]>;
  findOpenByPair(groupId: string, debtorId: string, creditorId: string): Promise<Settlement | null>;
  updateStatus(settlementId: string, status: string): Promise<void>;
  updateRemainingAmount(
    settlementId: string,
    remainingAmount: number,
    status: string,
    resolvedAt?: Date,
  ): Promise<void>;
  softDelete(settlementId: string): Promise<void>;
}
