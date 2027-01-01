import { ORPCError } from "@orpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BalancesData, GroupMember } from "@rakoi/api-contract";

// The setup's stand-in speaks English; this one reads the Spanish messages.
vi.mock("@rakoi/i18n", async () => {
  const es = (await import("../../../../../../../../packages/i18n/messages/es.json")).default;
  return {
    useTranslations: (ns: string) => (key: string, params?: Record<string, string>) => {
      const message = (es as unknown as Record<string, Record<string, string>>)[ns]?.[key];
      // The other namespaces only name the close button.
      if (message === undefined && ns === "settleUp") throw new Error(`${key} is not in es.json`);
      return (message ?? key).replace(/\{(\w+)\}/g, (_, name) => params?.[name] ?? `{${name}}`);
    },
    useLocale: () => ({ locale: "es" }),
  };
});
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
import { api } from "@/lib/api-client";
import { memberNames } from "../../member-names";
import { SettleUpSection } from "../settle-up-section";
import { NAMES, balances, debt, payment, settlement } from "./fixtures";

window.PointerEvent ??= MouseEvent as unknown as typeof PointerEvent;

const members = Object.entries(NAMES).map(
  ([id, displayName]) => ({ id, displayName, isOffline: id === "mateo" }) as GroupMember,
);
const names = memberNames(
  Object.entries(NAMES).map(([memberId, name]) => ({ memberId, name })),
  "Sin nombre",
);
const refusal = (message: string) => new ORPCError("BAD_REQUEST", { message });

function renderSection(data: Partial<BalancesData>) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SettleUpSection
        groupId="g-1"
        groupCurrency="PEN"
        currentMemberId="me"
        members={members}
        names={names}
        data={balances(data)}
        status="ready"
        onRetry={() => {}}
      />
    </QueryClientProvider>,
  );
}

const open = async () => {
  await userEvent.click(screen.getByRole("button", { name: /^Registrar pago/ }));
  return screen.findByRole("dialog");
};

const toasted = (message: string) =>
  waitFor(() => expect(toast.error).toHaveBeenCalledWith(message));

const overAmount = "Es más de lo que queda por pagar. Revisa el monto e inténtalo de nuevo.";

describe("settle-up in Spanish", () => {
  it("translates a refused payment", async () => {
    vi.mocked(api.groups.createSettlement).mockRejectedValue(
      refusal("Invalid cross-currency settlement: amount_exceeds_open_balance"),
    );
    renderSection({ simplifiedDebtsByCurrency: [debt("me", "diego", 8000)] });

    const dialog = await open();
    await userEvent.click(within(dialog).getByTestId("pay-method-cash"));
    await userEvent.click(within(dialog).getByTestId("settle-confirm"));

    await toasted(overAmount);
  });

  it("translates a reminder already sent", async () => {
    vi.mocked(api.payments.sendReminder).mockRejectedValue(
      new ORPCError("TOO_MANY_REQUESTS", {
        message: "Reminder already sent in the last 24 hours",
      }),
    );
    renderSection({ simplifiedDebtsByCurrency: [debt("lucia", "me", 4200)] });

    const dialog = await open();
    await userEvent.click(within(dialog).getByRole("button", { name: "Enviar recordatorio" }));

    await toasted("Ya se envió un recordatorio en las últimas 24 horas.");
  });

  it("translates a payment already answered, and hides what it cannot explain", async () => {
    vi.mocked(api.payments.confirmPayment)
      .mockRejectedValueOnce(refusal("Payment is not in submitted status"))
      .mockRejectedValueOnce(new Error("Failed to confirm payment"));
    renderSection({
      settlements: [settlement("s1", "mateo", "me", { payments: [payment("p1")] })],
    });
    const yes = screen.getByRole("button", { name: "Sí, me llegó" });

    await userEvent.click(yes);
    await toasted("Este pago ya tiene respuesta.");
    await waitFor(() => expect(yes).toBeEnabled());
    await userEvent.click(yes);
    await toasted("No se pudo confirmar el pago");
  });

  it("translates a dispute that failed", async () => {
    vi.mocked(api.payments.disputePayment).mockRejectedValue(new Error("Boom"));
    renderSection({
      settlements: [settlement("s1", "mateo", "me", { payments: [payment("p1")] })],
    });

    await userEvent.click(screen.getByRole("button", { name: "Disputar" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Disputar pago" }));

    await toasted("No se pudo disputar el pago");
  });

  it("says nobody can confirm a payment to someone without an account", async () => {
    renderSection({
      simplifiedDebtsByCurrency: [debt("me", "mateo", 8000)],
      settlements: [
        settlement("s1", "me", "mateo", { payments: [payment("p1", { submittedBy: "me" })] }),
      ],
    });

    expect(screen.getByTestId("debt-row").textContent!.replace(/\u00a0/g, " ")).toContain(
      "S/ 50.00 queda sin confirmar hasta que Mateo se una y reclame su lugar",
    );
  });
});
