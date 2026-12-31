import { describe, it, expect, vi } from "vitest";
import { Effect, Layer } from "effect";
import { createPaidRecurringBill } from "../create-paid-recurring-bill";
import { LedgerEntryRepo, RecurringBillRepo } from "../../services";
import { mockLedgerEntryRepo, mockRecurringBillRepo } from "../../__tests__/mocks/repos";
import {
  LEDGER_ENTRY_SOURCE,
  LEDGER_ENTRY_STATUS,
  LEDGER_SYNC_STATUS,
} from "@rakoi/domain/constants";

const makeBill = (overrides = {}) => ({
  id: "bill-1",
  userId: "user-1",
  name: "Netflix",
  amount: 3990,
  currency: "PEN",
  category: "entertainment",
  dueDayOfMonth: 15,
  active: true,
  type: "expense" as const,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const makeBillEntry = (overrides = {}) => ({
  id: "bill-entry-1",
  recurringBillId: "bill-1",
  userId: "user-1",
  month: "2026-03",
  dueDate: new Date("2026-03-15T00:00:00.000Z"),
  paidAt: null,
  ledgerEntryId: null,
  amountOverride: null,
  note: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const makeLedgerEntry = (overrides = {}) => ({
  id: "ledger-1",
  userId: "user-1",
  type: "expense" as const,
  amount: 3990,
  currency: "PEN",
  category: "entertainment",
  description: "Netflix — March 2026",
  date: new Date("2026-03-04T00:00:00.000Z"),
  receiptUrl: null,
  note: null,
  source: LEDGER_ENTRY_SOURCE.RECURRING_BILL,
  sourceId: "bill-entry-1",
  syncStatus: LEDGER_SYNC_STATUS.DETACHED,
  status: LEDGER_ENTRY_STATUS.PENDING,
  confirmedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe("createPaidRecurringBill", () => {
  it("creates bill, bill entry, ledger entry and confirms it with the paidOn date", async () => {
    const billRepo = mockRecurringBillRepo();
    const ledgerRepo = mockLedgerEntryRepo();
    const bill = makeBill();
    const billEntry = makeBillEntry();
    const ledgerEntry = makeLedgerEntry();

    vi.mocked(billRepo.createBill).mockResolvedValue(bill);
    vi.mocked(billRepo.createEntry).mockResolvedValue(billEntry);
    vi.mocked(ledgerRepo.create).mockResolvedValue(ledgerEntry);
    vi.mocked(ledgerRepo.update).mockResolvedValue({
      ...ledgerEntry,
      status: LEDGER_ENTRY_STATUS.CONFIRMED,
    });
    vi.mocked(billRepo.markEntryPaid).mockResolvedValue({
      ...billEntry,
      paidAt: new Date(),
    } as never);

    const result = await Effect.runPromise(
      createPaidRecurringBill(
        {
          name: "Netflix",
          amount: 3990,
          currency: "PEN",
          category: "entertainment",
          dueDayOfMonth: 15,
          paidOn: new Date("2026-03-04T00:00:00.000Z"),
        },
        "user-1",
      ).pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(result.id).toBe("bill-1");
    expect(billRepo.createEntry).toHaveBeenCalledWith({
      recurringBillId: "bill-1",
      userId: "user-1",
      month: "2026-03",
      dueDate: new Date("2026-03-15T00:00:00.000Z"),
    });
    expect(ledgerRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: "user-1",
        amount: 3990,
        currency: "PEN",
        category: "entertainment",
        description: "Netflix — March 2026",
        date: new Date("2026-03-04T00:00:00.000Z"),
        source: LEDGER_ENTRY_SOURCE.RECURRING_BILL,
        sourceId: "bill-entry-1",
        status: LEDGER_ENTRY_STATUS.PENDING,
      }),
    );
    expect(ledgerRepo.update).toHaveBeenCalledWith(
      "ledger-1",
      expect.objectContaining({ status: LEDGER_ENTRY_STATUS.CONFIRMED }),
    );
    expect(billRepo.markEntryPaid).toHaveBeenCalledWith("bill-entry-1", {
      paidAt: new Date("2026-03-04T00:00:00.000Z"),
      ledgerEntryId: "ledger-1",
    });
  });

  it("writes an income ledger entry when the bill is recurring income", async () => {
    const billRepo = mockRecurringBillRepo();
    const ledgerRepo = mockLedgerEntryRepo();
    vi.mocked(billRepo.createBill).mockResolvedValue(
      makeBill({
        type: "income",
        name: "Sueldo",
        amount: 300000,
        category: "salary",
        dueDayOfMonth: 1,
      }),
    );
    vi.mocked(billRepo.createEntry).mockResolvedValue(makeBillEntry());
    vi.mocked(ledgerRepo.create).mockResolvedValue(makeLedgerEntry({ type: "income" }));
    vi.mocked(ledgerRepo.update).mockResolvedValue(
      makeLedgerEntry({ type: "income", status: "confirmed" }),
    );
    vi.mocked(billRepo.markEntryPaid).mockResolvedValue(makeBillEntry() as never);

    await Effect.runPromise(
      createPaidRecurringBill(
        {
          name: "Sueldo",
          amount: 300000,
          currency: "PEN",
          category: "salary",
          dueDayOfMonth: 1,
          type: "income",
          paidOn: new Date("2026-03-04T00:00:00.000Z"),
        },
        "user-1",
      ).pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(ledgerRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: "income", amount: 300000, category: "salary" }),
    );
  });

  it("normalizes a paidOn with a time component to UTC midnight", async () => {
    const billRepo = mockRecurringBillRepo();
    const ledgerRepo = mockLedgerEntryRepo();
    vi.mocked(billRepo.createBill).mockResolvedValue(makeBill());
    vi.mocked(billRepo.createEntry).mockResolvedValue(makeBillEntry());
    vi.mocked(ledgerRepo.create).mockResolvedValue(makeLedgerEntry());
    vi.mocked(ledgerRepo.update).mockResolvedValue(makeLedgerEntry({ status: "confirmed" }));
    vi.mocked(billRepo.markEntryPaid).mockResolvedValue(makeBillEntry() as never);

    await Effect.runPromise(
      createPaidRecurringBill(
        {
          name: "Netflix",
          amount: 3990,
          currency: "PEN",
          category: "entertainment",
          dueDayOfMonth: 15,
          paidOn: new Date("2026-03-04T23:30:00.000Z"),
        },
        "user-1",
      ).pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(ledgerRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ date: new Date("2026-03-04T00:00:00.000Z") }),
    );
  });

  it("clamps the due date to the last day of the month", async () => {
    const billRepo = mockRecurringBillRepo();
    const ledgerRepo = mockLedgerEntryRepo();
    vi.mocked(billRepo.createBill).mockResolvedValue(makeBill({ dueDayOfMonth: 31 }));
    vi.mocked(billRepo.createEntry).mockResolvedValue(makeBillEntry({ month: "2026-02" }));
    vi.mocked(ledgerRepo.create).mockResolvedValue(makeLedgerEntry());
    vi.mocked(ledgerRepo.update).mockResolvedValue(makeLedgerEntry({ status: "confirmed" }));
    vi.mocked(billRepo.markEntryPaid).mockResolvedValue(makeBillEntry() as never);

    await Effect.runPromise(
      createPaidRecurringBill(
        {
          name: "Netflix",
          amount: 3990,
          currency: "PEN",
          category: "entertainment",
          dueDayOfMonth: 31,
          paidOn: new Date("2026-02-10T00:00:00.000Z"),
        },
        "user-1",
      ).pipe(
        Effect.provide(Layer.succeed(LedgerEntryRepo, ledgerRepo)),
        Effect.provide(Layer.succeed(RecurringBillRepo, billRepo)),
      ),
    );

    expect(billRepo.createEntry).toHaveBeenCalledWith(
      expect.objectContaining({ dueDate: new Date("2026-02-28T00:00:00.000Z") }),
    );
  });
});
