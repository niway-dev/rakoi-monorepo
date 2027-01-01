import { describe, it, expect } from "vitest";
import { render } from "@react-email/render";
import { EmailTemplateMap, EMAIL_TEMPLATE_VALUES } from "../../templates/index";

const billingBeginningData = {
  userName: "Ana",
  month: "May 2026",
  bills: [
    { name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 },
    { name: "Spotify", amount: 1500, currency: "PEN", dueDay: 10 },
  ],
  totals: [{ amount: 5000, currency: "PEN" }],
  appUrl: "https://rakoi.app",
};

const twoCurrencyBeginningData = {
  ...billingBeginningData,
  bills: [
    { name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 },
    { name: "Spotify", amount: 1200, currency: "USD", dueDay: 10 },
  ],
  totals: [
    { amount: 3500, currency: "PEN" },
    { amount: 1200, currency: "USD" },
  ],
};

const billingMidMonthData = {
  userName: "Ana",
  month: "May 2026",
  pendingBills: [{ name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 }],
  paidCount: 2,
  appUrl: "https://rakoi.app",
};

const billingEndMonthData = {
  userName: "Ana",
  month: "May 2026",
  pendingBills: [
    { name: "Netflix", amount: 3500, currency: "PEN", dueDay: 5 },
    { name: "Claro", amount: 8000, currency: "PEN", dueDay: 28 },
  ],
  daysLeft: 3,
  appUrl: "https://rakoi.app",
};

const invitationData = {
  condominiumName: "Edificio Sol",
  invitedByName: "Pedro",
  role: "resident",
  inviteUrl: "https://rakoi.app/invite/abc123",
  code: "ABC123",
};

describe("EmailTemplateMap[BILLING_BEGINNING]", () => {
  const entry = EmailTemplateMap[EMAIL_TEMPLATE_VALUES.BILLING_BEGINNING];

  it("produces correct subject with formatted total", () => {
    expect(entry.subject(billingBeginningData)).toBe("Your bills for May 2026 — PEN 50.00");
  });

  it("lists each currency's total apart in the subject and body", async () => {
    expect(entry.subject(twoCurrencyBeginningData)).toBe(
      "Your bills for May 2026 — PEN 35.00, USD 12.00",
    );
    const text = await render(entry.component(twoCurrencyBeginningData), {
      plainText: true,
    });
    expect(text).toContain("PEN 35.00");
    expect(text).toContain("USD 12.00");
    expect(text).not.toContain("47.00");
  });

  it("formats a currency without decimals in whole units", async () => {
    const data = {
      ...billingBeginningData,
      bills: [{ name: "Ramen", amount: 5000, currency: "JPY", dueDay: 5 }],
      totals: [{ amount: 5000, currency: "JPY" }],
    };
    expect(entry.subject(data)).toBe("Your bills for May 2026 — JPY 5000");
    const text = await render(entry.component(data), { plainText: true });
    expect(text).toContain("JPY 5000");
    expect(text).not.toContain("JPY 50.00");
  });

  it("renders component with bill names in HTML", async () => {
    const html = await render(entry.component(billingBeginningData));
    expect(html).toContain("Netflix");
    expect(html).toContain("Spotify");
    expect(html).toContain("35.00");
    expect(html).toContain("15.00");
  });

  it("renders component with CTA link to wallet", async () => {
    const html = await render(entry.component(billingBeginningData));
    expect(html).toContain("https://rakoi.app/wallet");
  });

  it("renders component with bills in plain text", async () => {
    const text = await render(entry.component(billingBeginningData), {
      plainText: true,
    });
    expect(text).toContain("Netflix");
    expect(text).toContain("Spotify");
  });
});

describe("EmailTemplateMap[BILLING_MID_MONTH]", () => {
  const entry = EmailTemplateMap[EMAIL_TEMPLATE_VALUES.BILLING_MID_MONTH];

  it("produces correct subject with pending count", () => {
    expect(entry.subject(billingMidMonthData)).toBe("1 bill(s) still pending in May 2026");
  });

  it("renders component with pending bills in HTML", async () => {
    const html = await render(entry.component(billingMidMonthData));
    expect(html).toContain("Netflix");
    expect(html).toContain("35.00");
  });

  it("formats each pending bill with its own currency exponent", async () => {
    const text = await render(
      entry.component({
        ...billingMidMonthData,
        pendingBills: [{ name: "Ramen", amount: 5000, currency: "JPY", dueDay: 5 }],
      }),
      { plainText: true },
    );
    expect(text).toContain("JPY 5000");
    expect(text).not.toContain("JPY 50.00");
  });

  it("renders component showing paid count when paidCount > 0", async () => {
    const html = await render(entry.component(billingMidMonthData));
    expect(html).toContain("already paid");
  });

  it("renders component omitting paid note when paidCount is 0", async () => {
    const html = await render(entry.component({ ...billingMidMonthData, paidCount: 0 }));
    expect(html).not.toContain("already paid");
  });
});

describe("EmailTemplateMap[BILLING_END_MONTH]", () => {
  const entry = EmailTemplateMap[EMAIL_TEMPLATE_VALUES.BILLING_END_MONTH];

  it("produces correct subject with pending count and days left", () => {
    expect(entry.subject(billingEndMonthData)).toBe("Don't forget — 2 bill(s) due in 3 days");
  });

  it("renders component with all unpaid bills in HTML", async () => {
    const html = await render(entry.component(billingEndMonthData));
    expect(html).toContain("Netflix");
    expect(html).toContain("Claro");
    expect(html).toContain("35.00");
    expect(html).toContain("80.00");
  });

  it("renders component with days left urgency note", async () => {
    const html = await render(entry.component(billingEndMonthData));
    expect(html).toContain("3");
  });
});

describe("EmailTemplateMap[INVITATION]", () => {
  const entry = EmailTemplateMap[EMAIL_TEMPLATE_VALUES.INVITATION];

  it("produces correct subject with condominium name", () => {
    expect(entry.subject(invitationData)).toBe("Has sido invitado a Edificio Sol");
  });

  it("renders component with condominium name in HTML", async () => {
    const html = await render(entry.component(invitationData));
    expect(html).toContain("Edificio Sol");
  });

  it("renders component with invite URL", async () => {
    const html = await render(entry.component(invitationData));
    expect(html).toContain("https://rakoi.app/invite/abc123");
  });

  it("renders component with invite code", async () => {
    const html = await render(entry.component(invitationData));
    expect(html).toContain("A");
    expect(html).toContain("B");
    expect(html).toContain("C");
  });
});
