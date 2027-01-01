import { describe, expect, it } from "vitest";
import { paymentsContract } from "../payments.contract";

const sendReminderInput = paymentsContract.sendReminder["~orpc"].inputSchema!;

const baseInput = { groupId: "g_1", debtorMemberId: "m_1", amount: 1250 };

describe("payments.contract sendReminder input", () => {
  it("keeps currency optional so existing callers work unchanged", () => {
    const result = sendReminderInput.safeParse(baseInput);

    expect(result.success).toBe(true);
    if (result.success) expect(result.data.currency).toBeUndefined();
  });

  it("accepts a supported currency code", () => {
    const result = sendReminderInput.safeParse({ ...baseInput, currency: "USD" });

    expect(result.success).toBe(true);
    if (result.success) expect(result.data.currency).toBe("USD");
  });

  it.each(["BTC", "pen", ""])("rejects unsupported currency %j", (currency) => {
    expect(sendReminderInput.safeParse({ ...baseInput, currency }).success).toBe(false);
  });
});
