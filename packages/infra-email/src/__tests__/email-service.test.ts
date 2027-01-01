import { describe, it, expect, vi, beforeEach } from "vitest";
import { EmailService } from "../email-service";
import { EMAIL_TEMPLATE_VALUES } from "../templates/types";
import type { IEmailProvider } from "../providers/email-provider.interface";

const mockProvider: IEmailProvider = {
  send: vi.fn(),
};

const FROM = "notification@rakoi.app";

describe("EmailService", () => {
  let service: EmailService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new EmailService(mockProvider, FROM);
  });

  it("calls provider.send with correct to and from", async () => {
    await service.sendEmail(EMAIL_TEMPLATE_VALUES.INVITATION, "user@example.com", {
      condominiumName: "Edificio Sol",
      invitedByName: "Pedro",
      role: "resident",
      inviteUrl: "https://rakoi.app/invite/abc",
      code: "ABC123",
    });

    expect(mockProvider.send).toHaveBeenCalledOnce();
    const call = vi.mocked(mockProvider.send).mock.calls[0]![0]!;
    expect(call.to).toBe("user@example.com");
    expect(call.from).toBe(FROM);
  });

  it("calls provider.send with correct subject for INVITATION", async () => {
    await service.sendEmail(EMAIL_TEMPLATE_VALUES.INVITATION, "user@example.com", {
      condominiumName: "Edificio Sol",
      invitedByName: "Pedro",
      role: "resident",
      inviteUrl: "https://rakoi.app/invite/abc",
      code: "ABC123",
    });

    const call = vi.mocked(mockProvider.send).mock.calls[0]![0]!;
    expect(call.subject).toBe("Has sido invitado a Edificio Sol");
  });

  it("calls provider.send with html and text fields populated", async () => {
    await service.sendEmail(EMAIL_TEMPLATE_VALUES.BILLING_BEGINNING, "user@example.com", {
      userName: "Ana",
      month: "May 2026",
      bills: [{ name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 }],
      totals: [{ amount: 3500, currency: "PEN" }],
      appUrl: "https://rakoi.app",
    });

    const call = vi.mocked(mockProvider.send).mock.calls[0]![0]!;
    expect(call.html).toBeTruthy();
    expect(typeof call.html).toBe("string");
    expect(call.html.length).toBeGreaterThan(0);
    expect(call.text).toBeTruthy();
    expect(typeof call.text).toBe("string");
    expect(call.text.length).toBeGreaterThan(0);
  });

  it("calls provider.send with correct subject for BILLING_BEGINNING", async () => {
    await service.sendEmail(EMAIL_TEMPLATE_VALUES.BILLING_BEGINNING, "user@example.com", {
      userName: "Ana",
      month: "May 2026",
      bills: [{ name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 }],
      totals: [{ amount: 3500, currency: "PEN" }],
      appUrl: "https://rakoi.app",
    });

    const call = vi.mocked(mockProvider.send).mock.calls[0]![0]!;
    expect(call.subject).toBe("Your bills for May 2026 — PEN 35.00");
  });

  it("calls provider.send with correct subject for BILLING_MID_MONTH", async () => {
    await service.sendEmail(EMAIL_TEMPLATE_VALUES.BILLING_MID_MONTH, "user@example.com", {
      userName: "Ana",
      month: "June 2026",
      pendingBills: [
        { name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 },
        { name: "Claro", amount: 8000, currency: "PEN", dueDay: 10 },
      ],
      paidCount: 1,
      appUrl: "https://rakoi.app",
    });

    const call = vi.mocked(mockProvider.send).mock.calls[0]![0]!;
    expect(call.subject).toBe("2 bill(s) still pending in June 2026");
  });

  it("calls provider.send with correct subject for BILLING_END_MONTH", async () => {
    await service.sendEmail(EMAIL_TEMPLATE_VALUES.BILLING_END_MONTH, "user@example.com", {
      userName: "Ana",
      month: "May 2026",
      pendingBills: [{ name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 }],
      daysLeft: 5,
      appUrl: "https://rakoi.app",
    });

    const call = vi.mocked(mockProvider.send).mock.calls[0]![0]!;
    expect(call.subject).toBe("Don't forget — 1 bill(s) due in 5 days");
  });
});
