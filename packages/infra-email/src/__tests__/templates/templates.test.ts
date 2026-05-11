import { describe, it, expect } from "vitest";
import { billingBeginningEmail } from "../../templates/billing-beginning";
import { billingMidMonthEmail } from "../../templates/billing-mid-month";
import { billingEndMonthEmail } from "../../templates/billing-end-month";

describe("billingBeginningEmail", () => {
  const data = {
    userName: "Ana",
    month: "May 2026",
    bills: [
      { name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 },
      { name: "Spotify", amount: 1500, currency: "PEN", dueDay: 10 },
    ],
    totalAmount: 5000,
    currency: "PEN",
    appUrl: "https://rakoi.app",
  };

  it("produces correct subject with formatted total", () => {
    const { subject } = billingBeginningEmail(data);
    expect(subject).toBe("Your bills for May 2026 — PEN 50.00");
  });

  it("includes all bills in HTML", () => {
    const { html } = billingBeginningEmail(data);
    expect(html).toContain("Netflix");
    expect(html).toContain("Spotify");
    expect(html).toContain("35.00");
    expect(html).toContain("15.00");
  });

  it("includes CTA link to wallet in HTML", () => {
    const { html } = billingBeginningEmail(data);
    expect(html).toContain("https://rakoi.app/wallet");
  });

  it("includes all bills in plain text", () => {
    const { text } = billingBeginningEmail(data);
    expect(text).toContain("Netflix");
    expect(text).toContain("Spotify");
    expect(text).toContain("https://rakoi.app/wallet");
  });
});

describe("billingMidMonthEmail", () => {
  const data = {
    userName: "Ana",
    month: "May 2026",
    pendingBills: [{ name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 }],
    paidCount: 2,
    appUrl: "https://rakoi.app",
  };

  it("produces correct subject with pending count", () => {
    const { subject } = billingMidMonthEmail(data);
    expect(subject).toBe("1 bill(s) still pending in May 2026");
  });

  it("shows paid count in HTML when paidCount > 0", () => {
    const { html } = billingMidMonthEmail(data);
    expect(html).toContain("2 bill(s)");
  });

  it("omits paid note when paidCount is 0", () => {
    const { html } = billingMidMonthEmail({ ...data, paidCount: 0 });
    expect(html).not.toContain("already paid");
  });

  it("includes pending bills in HTML", () => {
    const { html } = billingMidMonthEmail(data);
    expect(html).toContain("Netflix");
    expect(html).toContain("35.00");
  });
});

describe("billingEndMonthEmail", () => {
  const data = {
    userName: "Ana",
    month: "May 2026",
    pendingBills: [
      { name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 },
      { name: "Claro", amount: 8000, currency: "PEN", dueDay: 28 },
    ],
    daysLeft: 3,
    appUrl: "https://rakoi.app",
  };

  it("produces correct subject with pending count and days left", () => {
    const { subject } = billingEndMonthEmail(data);
    expect(subject).toBe("Don't forget — 2 bill(s) due in 3 days");
  });

  it("lists all unpaid bills in HTML", () => {
    const { html } = billingEndMonthEmail(data);
    expect(html).toContain("Netflix");
    expect(html).toContain("Claro");
    expect(html).toContain("35.00");
    expect(html).toContain("80.00");
  });

  it("includes urgency note in HTML", () => {
    const { html } = billingEndMonthEmail(data);
    expect(html).toContain("3 days");
  });
});
