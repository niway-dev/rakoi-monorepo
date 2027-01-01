import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ORPCError } from "@orpc/client";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BalancesData, GroupMember } from "@rakoi/api-contract";

vi.mock("@/lib/api-client", () => ({
  api: {
    groups: { createSettlement: vi.fn(), createPayment: vi.fn() },
    payments: { confirmPayment: vi.fn(), disputePayment: vi.fn(), sendReminder: vi.fn() },
  },
  orpc: {},
}));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn(), track: vi.fn() }));
vi.mock("@rakoi/web-ui/v2", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui/v2")>()),
  toast: { success: vi.fn(), error: vi.fn() },
}));

import { toast } from "@rakoi/web-ui/v2";
import { groupBalancesKeys } from "@/hooks/use-group-balances";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { captureException, track } from "@/lib/analytics";
import { api } from "@/lib/api-client";
import { formatShellMoney } from "../../../shell/money";
import { memberNames } from "../../member-names";
import { SettleUpSection, type SettleUpSectionProps } from "../settle-up-section";
import { NAMES, balances, debt, payment, settlement } from "./fixtures";

window.PointerEvent ??= MouseEvent as unknown as typeof PointerEvent;

const createSettlement = vi.mocked(api.groups.createSettlement);
const createPayment = vi.mocked(api.groups.createPayment);
const confirmPayment = vi.mocked(api.payments.confirmPayment);
const disputePayment = vi.mocked(api.payments.disputePayment);
const sendReminder = vi.mocked(api.payments.sendReminder);

const ok = <T,>(data: T) => ({ data, error: null }) as never;

const members = Object.entries(NAMES).map(
  ([id, displayName]) => ({ id, displayName, isOffline: id === "mateo" }) as GroupMember,
);
const names = memberNames(
  Object.entries(NAMES).map(([memberId, name]) => ({ memberId, name })),
  "No name",
);

// The formatter joins the sign and the figure with a non-breaking space.
const plain = (value: string) => value.replace(/\u00a0/g, " ");
const usd = (amountMinor: number) => plain(formatShellMoney(amountMinor, "USD"));

const onRetry = vi.fn();

function renderSection(
  data: Partial<BalancesData> | null,
  props: Partial<SettleUpSectionProps> = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const section = (next: Partial<BalancesData> | null) => (
    <QueryClientProvider client={queryClient}>
      <SettleUpSection
        groupId="g-1"
        groupCurrency="PEN"
        currentMemberId="me"
        members={members}
        names={names}
        data={next ? balances(next) : undefined}
        status={next ? "ready" : "failed"}
        onRetry={onRetry}
        {...props}
      />
    </QueryClientProvider>
  );
  const view = render(section(data));
  const refetched = (next: Partial<BalancesData>) => view.rerender(section(next));
  return { ...view, invalidate, refetched };
}

const rows = () => screen.getAllByTestId("debt-row").map((row) => plain(row.textContent!));
const record = (debtName: RegExp) => screen.getByRole("button", { name: debtName });
const sheet = () => screen.findByRole("dialog");

const refreshed = (invalidate: ReturnType<typeof renderSection>["invalidate"]) =>
  expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey)).toEqual(
    expect.arrayContaining([groupDetailKeys.all, groupBalancesKeys.all, groupKeys.all]),
  );

beforeEach(() => {
  createSettlement.mockResolvedValue(ok({ id: "s-new" }));
  createPayment.mockResolvedValue(ok({ id: "p-new" }));
  confirmPayment.mockResolvedValue(ok({ confirmed: true }));
  disputePayment.mockResolvedValue(ok({ disputed: true }));
  sendReminder.mockResolvedValue(ok({ success: true }));
});

afterEach(() => vi.restoreAllMocks());

const refusal = (message: string) => new ORPCError("BAD_REQUEST", { message });

const threeDebts = {
  simplifiedDebtsByCurrency: [
    debt("mateo", "me", 32300),
    debt("lucia", "me", 4200),
    debt("lucia", "diego", 11100),
  ],
};

describe("SettleUpSection list", () => {
  it("says who pays whom, and offers to record only my own debts", () => {
    renderSection(threeDebts);

    expect(screen.getByRole("heading", { name: "Who pays whom" })).toBeInTheDocument();
    expect(rows()).toEqual([
      "MHMateo to youS/ 323.00Record",
      "LQLucía to youS/ 42.00Record",
      "LQLucía to DiegoS/ 111.00",
    ]);
    expect(screen.getAllByTestId("settle-trigger")).toHaveLength(2);
  });

  it("names what I owe", () => {
    renderSection({ simplifiedDebtsByCurrency: [debt("me", "diego", 18540)] });

    expect(rows()).toEqual(["DRYou to DiegoS/ 185.40Record"]);
  });

  it("keeps each debt in its own currency", () => {
    renderSection({
      simplifiedDebtsByCurrency: [debt("me", "diego", 2000), debt("mateo", "me", 4000, "USD")],
    });

    expect(rows()).toEqual(["DRYou to DiegoS/ 20.00Record", `MHMateo to you${usd(4000)}Record`]);
    expect(screen.getByTestId("currency-balances-panel")).toHaveTextContent(
      "Each currency settles on its own.",
    );
  });

  it("says everyone is settled when nothing is owed", () => {
    renderSection({});

    expect(screen.getByText("Everyone is settled up.")).toBeInTheDocument();
  });

  it("never says so when the balances did not load", async () => {
    renderSection(null);

    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load who pays whom.");
    expect(screen.queryByText("Everyone is settled up.")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("waits while the balances load", () => {
    renderSection(null, { status: "loading" });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText("Everyone is settled up.")).not.toBeInTheDocument();
  });
});

describe("recording a payment I made", () => {
  const owe = { simplifiedDebtsByCurrency: [debt("me", "diego", 8000, "USD")] };

  it("reports it in the debt's currency and refreshes what changes", async () => {
    const { invalidate } = renderSection(owe);

    await userEvent.click(record(/^Record payment: You to Diego/));
    const dialog = await sheet();
    expect(within(dialog).getByRole("heading")).toHaveTextContent("Record your payment to Diego");
    const amount = within(dialog).getByTestId("settle-amount");
    expect(amount).toHaveValue("80.00");
    await userEvent.clear(amount);
    await userEvent.type(amount, "30");
    await userEvent.click(within(dialog).getByTestId("pay-method-yape"));
    await userEvent.type(within(dialog).getByLabelText("Note (optional)"), "sent at 3pm");
    await userEvent.click(within(dialog).getByRole("button", { name: "Report payment" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(createSettlement).toHaveBeenCalledWith({
      groupId: "g-1",
      debtorId: "me",
      creditorId: "diego",
      amount: 8000,
      fromCurrency: "USD",
    });
    expect(createPayment).toHaveBeenCalledWith({
      groupId: "g-1",
      settlementId: "s-new",
      amount: 3000,
      method: "yape",
      note: "sent at 3pm",
    });
    expect(track).toHaveBeenCalledWith("payment_submitted");
    expect(track).toHaveBeenCalledWith("settlements_pay_optimized");
    expect(toast.success).toHaveBeenCalledWith("Payment reported. Diego has to confirm it.");
    refreshed(invalidate);
  });

  it("asks for a method and an amount within what is owed", async () => {
    renderSection(owe);

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    const confirm = within(dialog).getByTestId("settle-confirm");
    expect(confirm).toBeDisabled();
    await userEvent.click(within(dialog).getByTestId("pay-method-cash"));
    expect(within(dialog).getByTestId("pay-method-cash")).toHaveAttribute("aria-pressed", "true");
    expect(confirm).toBeEnabled();

    const amount = within(dialog).getByTestId("settle-amount");
    await userEvent.clear(amount);
    await userEvent.type(amount, "80.01");
    expect(confirm).toBeDisabled();
    expect(amount).toHaveAccessibleDescription(`At most ${formatShellMoney(8000, "USD")}.`);
    await userEvent.clear(amount);
    await userEvent.type(amount, "1.005");
    expect(confirm).toBeDisabled();
    expect(amount).toHaveAccessibleDescription("Enter a valid amount.");
  });

  it("takes amounts of a currency without cents as typed", async () => {
    renderSection({ simplifiedDebtsByCurrency: [debt("me", "diego", 3200, "JPY")] });

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    expect(within(dialog).getByTestId("settle-amount")).toHaveValue("3200");
    await userEvent.click(within(dialog).getByTestId("pay-method-cash"));
    await userEvent.click(within(dialog).getByTestId("settle-confirm"));

    await waitFor(() =>
      expect(createPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 3200 })),
    );
    expect(createSettlement).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 3200, fromCurrency: "JPY" }),
    );
  });

  it("reports a refusal and keeps the sheet open", async () => {
    createPayment.mockRejectedValue(refusal("Failed to create payment"));
    const { invalidate } = renderSection(owe);

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    await userEvent.click(within(dialog).getByTestId("pay-method-cash"));
    await userEvent.click(within(dialog).getByTestId("settle-confirm"));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "That's more than what is left to pay. Check the amount and try again.",
      ),
    );
    expect(captureException).toHaveBeenCalledWith(refusal("Failed to create payment"), {
      source: "create_payment",
      groupId: "g-1",
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
    // The refusal may mean the figures on screen are stale.
    refreshed(invalidate);
  });

  it("reports a record that could not be opened, and pays nothing", async () => {
    const error = new Error("Failed to create settlement");
    createSettlement.mockRejectedValue(error);
    renderSection(owe);

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    await userEvent.click(within(dialog).getByTestId("pay-method-cash"));
    await userEvent.click(within(dialog).getByTestId("settle-confirm"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not record the payment"));
    expect(captureException).toHaveBeenCalledWith(error, {
      source: "create_payment",
      groupId: "g-1",
    });
    expect(createPayment).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  // Item 1: the debt moved while the sheet was open.
  it("retries with the refreshed debt after a refusal", async () => {
    createSettlement.mockRejectedValueOnce(
      refusal("Invalid cross-currency settlement: amount_exceeds_open_balance"),
    );
    const { refetched } = renderSection(owe);

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    const amount = within(dialog).getByTestId("settle-amount");
    await userEvent.clear(amount);
    await userEvent.type(amount, "70");
    await userEvent.click(within(dialog).getByTestId("pay-method-cash"));
    await userEvent.click(within(dialog).getByTestId("settle-confirm"));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "That's more than what is left to pay. Check the amount and try again.",
      ),
    );

    refetched({ simplifiedDebtsByCurrency: [debt("me", "diego", 5000, "USD")] });

    // What was typed stays; the limit is the new one.
    expect(amount).toHaveValue("70");
    expect(amount).toHaveAccessibleDescription(`At most ${formatShellMoney(5000, "USD")}.`);
    await userEvent.clear(amount);
    await userEvent.type(amount, "40");
    await userEvent.click(within(dialog).getByTestId("settle-confirm"));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(createSettlement).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 5000 }));
    expect(createPayment).toHaveBeenCalledTimes(1);
    expect(createPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 4000 }));
  });

  it("moves an amount I did not touch along with the debt", async () => {
    const { refetched } = renderSection(owe);

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    refetched({ simplifiedDebtsByCurrency: [debt("me", "diego", 5000, "USD")] });

    expect(within(dialog).getByTestId("settle-amount")).toHaveValue("50.00");
    expect(plain(dialog.textContent!)).toContain(`Up to ${usd(5000)}`);
  });

  it("submits nothing once the debt is gone", async () => {
    const { refetched } = renderSection(owe);

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    await userEvent.click(within(dialog).getByTestId("pay-method-cash"));
    refetched({});

    expect(dialog).toHaveTextContent("There's nothing left to record here.");
    expect(within(dialog).getByTestId("settle-confirm")).toBeDisabled();
    await userEvent.type(within(dialog).getByTestId("settle-amount"), "{Enter}");
    expect(createSettlement).not.toHaveBeenCalled();
  });

  // Item 4: nobody can confirm for a seat that has no account.
  it("says nobody can confirm until the other person joins", async () => {
    const { refetched } = renderSection({
      simplifiedDebtsByCurrency: [debt("me", "mateo", 8000)],
    });

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    expect(dialog).toHaveTextContent(
      "Mateo has no account yet, so nobody can confirm it until they join and claim their spot.",
    );
    expect(dialog).not.toHaveTextContent("Mateo confirms it");
    await userEvent.click(within(dialog).getByTestId("pay-method-cash"));
    await userEvent.click(within(dialog).getByTestId("settle-confirm"));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        "Payment reported. It stays unconfirmed until Mateo joins and claims their spot.",
      ),
    );

    refetched({
      simplifiedDebtsByCurrency: [debt("me", "mateo", 8000)],
      settlements: [
        settlement("s1", "me", "mateo", {
          payments: [payment("p1", { submittedBy: "me", amount: 8000 })],
        }),
      ],
    });
    expect(rows()[0]).toContain(
      `${plain(formatShellMoney(8000, "PEN"))} can't be confirmed until Mateo joins and claims their spot`,
    );
  });

  it("waits for the answer before I can report again", () => {
    renderSection({
      ...owe,
      settlements: [
        settlement("s1", "me", "diego", {
          fromCurrency: "USD",
          payments: [payment("p1", { submittedBy: "me", amount: 3000 })],
        }),
      ],
    });

    expect(screen.queryByTestId("settle-trigger")).not.toBeInTheDocument();
    expect(rows()[0]).toContain(`Waiting for Diego to confirm ${usd(3000)}`);
  });

  it("says when an older open record limits the amount", async () => {
    renderSection({
      simplifiedDebtsByCurrency: [debt("me", "diego", 9000)],
      settlements: [
        settlement("s1", "me", "diego", { remainingAmount: 4000, status: "partially_paid" }),
      ],
    });

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    expect(within(dialog).getByTestId("settle-amount")).toHaveValue("40.00");
    expect(dialog).toHaveTextContent("An earlier record between you two is still open.");
    await userEvent.click(within(dialog).getByTestId("pay-method-cash"));
    await userEvent.click(within(dialog).getByTestId("settle-confirm"));

    // The record is sized to the debt; the server hands back the open one.
    await waitFor(() =>
      expect(createPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 4000 })),
    );
    expect(createSettlement).toHaveBeenCalledWith(expect.objectContaining({ amount: 9000 }));
  });

  it("offers no reminders to the person who owes", async () => {
    renderSection(owe);

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    expect(within(dialog).queryByRole("button", { name: /remind/i })).not.toBeInTheDocument();
  });
});

describe("recording a payment I received", () => {
  const owed = { simplifiedDebtsByCurrency: [debt("lucia", "me", 4200)] };

  it("marks it paid", async () => {
    renderSection(owed);

    await userEvent.click(record(/^Record payment: Lucía to you/));
    const dialog = await sheet();
    expect(within(dialog).getByRole("heading")).toHaveTextContent("Record Lucía's payment");
    await userEvent.click(within(dialog).getByTestId("pay-method-plin"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Mark as paid" }));

    await waitFor(() => expect(track).toHaveBeenCalledWith("creditor_marked_paid"));
    expect(createSettlement).toHaveBeenCalledWith(
      expect.objectContaining({ debtorId: "lucia", creditorId: "me", fromCurrency: "PEN" }),
    );
    expect(createPayment).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 4200, method: "plin", note: undefined }),
    );
    expect(toast.success).toHaveBeenCalledWith("Marked as paid");
  });

  it("sends a reminder in the app", async () => {
    renderSection(owed);

    await userEvent.click(record(/^Record payment/));
    await userEvent.click(within(await sheet()).getByRole("button", { name: "Send reminder" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Reminder sent"));
    expect(sendReminder).toHaveBeenCalledWith({
      groupId: "g-1",
      debtorMemberId: "lucia",
      amount: 4200,
      currency: "PEN",
    });
  });

  it("reports a reminder that failed", async () => {
    sendReminder.mockRejectedValue(
      new ORPCError("TOO_MANY_REQUESTS", {
        message: "Reminder already sent in the last 24 hours",
      }),
    );
    renderSection(owed);

    await userEvent.click(record(/^Record payment/));
    await userEvent.click(within(await sheet()).getByRole("button", { name: "Send reminder" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("A reminder already went out in the last 24 hours."),
    );
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "send_reminder",
      groupId: "g-1",
    });
  });

  // Without it the server words the amount in the group's currency.
  it("sends a reminder in the debt's own currency", async () => {
    renderSection({ simplifiedDebtsByCurrency: [debt("lucia", "me", 4000, "USD")] });

    await userEvent.click(record(/^Record payment/));
    await userEvent.click(within(await sheet()).getByRole("button", { name: "Send reminder" }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Reminder sent"));
    expect(sendReminder).toHaveBeenCalledWith({
      groupId: "g-1",
      debtorMemberId: "lucia",
      amount: 4000,
      currency: "USD",
    });
  });

  // The reminder endpoint takes soles and dollars only.
  it("offers only WhatsApp for a currency the reminder does not take", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    renderSection({ simplifiedDebtsByCurrency: [debt("lucia", "me", 4000, "EUR")] });

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    expect(within(dialog).queryByRole("button", { name: "Send reminder" })).not.toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Remind on WhatsApp" }));

    const url = open.mock.calls[0]![0] as string;
    expect(plain(decodeURIComponent(url))).toContain(
      `Hey Lucía, you owe ${plain(formatShellMoney(4000, "EUR"))} on Rakoi.`,
    );
  });

  // They have no account to notify.
  it("offers only WhatsApp for someone without an account", async () => {
    renderSection({ simplifiedDebtsByCurrency: [debt("mateo", "me", 4000)] });

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    expect(within(dialog).queryByRole("button", { name: "Send reminder" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Remind on WhatsApp" })).toBeInTheDocument();
  });
});

describe("someone who left the group", () => {
  // Item 3: the server only reminds active members.
  it("is offered only the WhatsApp reminder", async () => {
    renderSection(
      { simplifiedDebtsByCurrency: [debt("lucia", "me", 4000)] },
      { members: members.filter((member) => member.id !== "lucia") },
    );

    await userEvent.click(record(/^Record payment/));
    const dialog = await sheet();
    expect(within(dialog).queryByRole("button", { name: "Send reminder" })).not.toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Remind on WhatsApp" })).toBeInTheDocument();
  });
});

// Item 2: a closing sheet is still mounted when the next row is opened.
describe("opening another row while the sheet closes", () => {
  beforeEach(() => {
    Element.prototype.getAnimations = () =>
      [{ finished: new Promise(() => {}) }] as unknown as Animation[];
  });
  afterEach(() => {
    delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
  });

  it("starts the record form again for the other debt", async () => {
    renderSection(threeDebts);

    await userEvent.click(record(/^Record payment: Mateo to you/));
    const first = await sheet();
    await userEvent.clear(within(first).getByTestId("settle-amount"));
    await userEvent.type(within(first).getByTestId("settle-amount"), "7");
    await userEvent.click(within(first).getByTestId("pay-method-plin"));
    await userEvent.type(within(first).getByLabelText("Note (optional)"), "for Mateo");
    await userEvent.click(within(first).getByRole("button", { name: "Close" }));
    await userEvent.click(record(/^Record payment: Lucía to you/));

    const second = await sheet();
    expect(within(second).getByTestId("settle-amount")).toHaveValue("42.00");
    expect(within(second).getByTestId("pay-method-plin")).toHaveAttribute("aria-pressed", "false");
    expect(within(second).getByLabelText("Note (optional)")).toHaveValue("");
  });

  it("starts the dispute form again for the other payment", async () => {
    renderSection({
      settlements: [
        settlement("s1", "mateo", "me", { payments: [payment("p1")] }),
        settlement("s2", "lucia", "me", {
          payments: [payment("p2", { submittedBy: "lucia" })],
        }),
      ],
    });
    const dispute = (index: number) =>
      within(screen.getAllByTestId("pending-payment")[index]!).getByRole("button", {
        name: "Dispute",
        hidden: true,
      });

    await userEvent.click(dispute(0));
    const first = await sheet();
    await userEvent.type(within(first).getByLabelText("Reason (optional)"), "for the first");
    await userEvent.click(within(first).getByRole("button", { name: "Close" }));
    await userEvent.click(dispute(1));

    expect(within(await sheet()).getByLabelText("Reason (optional)")).toHaveValue("");
  });
});

describe("a payment waiting for my answer", () => {
  const data = {
    simplifiedDebtsByCurrency: [debt("mateo", "me", 9000, "USD")],
    settlements: [
      settlement("s1", "mateo", "me", {
        fromCurrency: "USD",
        payments: [payment("p1", { amount: 5000, note: "from Miami" })],
      }),
    ],
  };
  const pending = () => screen.getByTestId("pending-payment");

  it("says who paid how much, in that currency", () => {
    renderSection(data);

    const text = plain(pending().textContent!);
    expect(text).toContain(`Mateo says they paid you ${usd(5000)}`);
    expect(text).toContain("Yape");
    expect(text).toContain("Dec 30");
    expect(text).toContain("“from Miami”");
  });

  it("confirms it", async () => {
    const { invalidate } = renderSection(data);

    await userEvent.click(within(pending()).getByRole("button", { name: "Yes, I got it" }));

    await waitFor(() => expect(track).toHaveBeenCalledWith("payment_confirmed"));
    expect(confirmPayment).toHaveBeenCalledWith({ paymentId: "p1" });
    expect(toast.success).toHaveBeenCalledWith("Payment confirmed");
    refreshed(invalidate);
  });

  it("disputes it, with the reason", async () => {
    const { invalidate } = renderSection(data);

    await userEvent.click(within(pending()).getByRole("button", { name: "Dispute" }));
    const dialog = await sheet();
    await userEvent.type(within(dialog).getByLabelText("Reason (optional)"), "Nothing arrived");
    await userEvent.click(within(dialog).getByRole("button", { name: "Dispute payment" }));

    await waitFor(() => expect(track).toHaveBeenCalledWith("payment_disputed"));
    expect(disputePayment).toHaveBeenCalledWith({ paymentId: "p1", reason: "Nothing arrived" });
    refreshed(invalidate);
  });

  it("reports a confirmation that failed", async () => {
    confirmPayment.mockRejectedValue(new Error("Boom"));
    renderSection(data);

    await userEvent.click(within(pending()).getByRole("button", { name: "Yes, I got it" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not confirm the payment"));
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), {
      source: "confirm_payment",
      groupId: "g-1",
    });
  });

  it("says when the payment was already answered", async () => {
    confirmPayment.mockRejectedValue(refusal("Payment is not in submitted status"));
    renderSection(data);

    await userEvent.click(within(pending()).getByRole("button", { name: "Yes, I got it" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("This payment was already answered."),
    );
  });

  it("says when the payment is more than what is left", async () => {
    confirmPayment.mockRejectedValue(refusal("Payment exceeds remaining amount"));
    renderSection(data);

    await userEvent.click(within(pending()).getByRole("button", { name: "Yes, I got it" }));

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "That's more than what is left to pay. Check the amount and try again.",
      ),
    );
  });

  // Item 7: the same payment cannot be confirmed and disputed at once.
  it("holds the dispute while the confirmation is on its way", async () => {
    confirmPayment.mockReturnValue(new Promise(() => {}) as never);
    renderSection(data);

    await userEvent.click(within(pending()).getByRole("button", { name: "Yes, I got it" }));

    await waitFor(() =>
      expect(within(pending()).getByRole("button", { name: "Dispute" })).toBeDisabled(),
    );
  });

  it("keeps the sheet open when the dispute fails", async () => {
    const error = new Error("Failed to dispute payment");
    disputePayment.mockRejectedValue(error);
    renderSection(data);

    await userEvent.click(within(pending()).getByRole("button", { name: "Dispute" }));
    const dialog = await sheet();
    await userEvent.click(within(dialog).getByRole("button", { name: "Dispute payment" }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not dispute the payment"));
    expect(captureException).toHaveBeenCalledWith(error, {
      source: "dispute_payment",
      groupId: "g-1",
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(track).not.toHaveBeenCalled();
  });

  it("is shown even when no debt is left", () => {
    renderSection({ settlements: data.settlements });

    expect(pending()).toBeInTheDocument();
    expect(screen.queryByText("Everyone is settled up.")).not.toBeInTheDocument();
  });
});

describe("payment history", () => {
  const data = {
    settlements: [
      settlement("s1", "lucia", "diego", {
        fromCurrency: "USD",
        status: "settled",
        remainingAmount: 0,
        payments: [
          payment("p1", { status: "confirmed", method: "cash", submittedBy: "lucia" }),
          payment("p2", {
            status: "disputed",
            disputeReason: "Never arrived",
            createdAt: "2026-12-20T17:00:00.000Z",
          }),
        ],
      }),
    ],
  };

  it("stays closed until asked for", async () => {
    renderSection(data);
    const toggle = screen.getByRole("button", { name: "History" });

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTestId("history-row")).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    expect(screen.getAllByTestId("history-row").map((r) => plain(r.textContent!))).toEqual([
      `Lucía to Diego${usd(5000)}Confirmed · Cash · Dec 30`,
      `Lucía to Diego${usd(5000)}Disputed · Yape · Dec 20Never arrived`,
    ]);
  });

  it("is not offered before the first payment", () => {
    renderSection(threeDebts);

    expect(screen.queryByRole("button", { name: "History" })).not.toBeInTheDocument();
  });
});
