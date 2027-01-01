import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LedgerEntryRow } from "@rakoi/api-contract";

const api = vi.hoisted(() => ({ getDashboard: vi.fn(), updateEntry: vi.fn() }));

// The server and the browser's first paint have not hydrated yet.
const page = vi.hoisted(() => ({ hydrated: true }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useHydrated: () => page.hydrated,
}));

vi.mock("@/lib/api-client", () => ({
  api: { groups: {} },
  orpc: {
    wallet: {
      key: () => ["wallet"],
      getDashboard: {
        queryOptions: ({ input }: { input: unknown }) => ({
          queryKey: ["wallet", "getDashboard", input],
          queryFn: () => api.getDashboard(input),
        }),
      },
      listBills: {
        queryOptions: () => ({
          queryKey: ["wallet", "listBills"],
          queryFn: async () => ({ data: [], error: null }),
        }),
      },
      updateEntry: {
        mutationOptions: (options: object = {}) => ({
          mutationFn: (input: unknown) => api.updateEntry(input),
          ...options,
        }),
      },
    },
  },
}));

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@rakoi/web-ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@rakoi/web-ui")>()),
  toast,
}));
vi.mock("@/lib/analytics", () => ({ track: vi.fn(), captureException: vi.fn() }));

import { AddSheet } from "@/components/v2/add/add-sheet";
import { renderInRouter } from "@/components/v2/shell/__tests__/render-in-router";
import { captureException } from "@/lib/analytics";
import { dashboard, entryRow } from "./fixtures";

const ok = <T,>(data: T) => ({ data, error: null });

const taxi = entryRow({
  id: "taxi",
  description: "Taxi",
  date: "2026-12-30T00:00:00.000Z",
  note: "To work",
});

const show = (entries: LedgerEntryRow[]) =>
  api.getDashboard.mockResolvedValue(ok(dashboard({ recentEntries: entries })));

const open = (address = "/wallet?edit=taxi") => renderInRouter(<AddSheet />, address);

beforeEach(() => {
  vi.stubEnv("TZ", "America/Lima");
  page.hydrated = true;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 31, 15, 0));
  vi.clearAllMocks();
  show([taxi]);
  api.updateEntry.mockResolvedValue(ok(taxi));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const moveTo = async (day: string) => {
  await userEvent.click(await screen.findByRole("button", { name: /^Date:/ }));
  fireEvent.change(screen.getByLabelText("Date"), { target: { value: day } });
  await userEvent.click(screen.getByTestId("entry-submit"));
};

describe("editing a wallet entry", () => {
  it("opens with what was saved, and sends the change", async () => {
    const user = userEvent.setup();
    const { router } = await open();

    expect(await screen.findByRole("dialog", { name: "Edit entry" })).toBeInTheDocument();
    const amount = await screen.findByTestId("entry-amount");
    expect(amount).toHaveValue("18.50");
    expect(screen.getByTestId("entry-description")).toHaveValue("Taxi");

    await user.clear(amount);
    await user.type(amount, "21");
    await user.click(screen.getByTestId("entry-submit"));

    await waitFor(() =>
      expect(api.updateEntry).toHaveBeenCalledWith({
        id: "taxi",
        type: "expense",
        amount: 2100,
        currency: "PEN",
        category: "transport",
        description: "Taxi",
        date: new Date("2026-12-30"),
        note: "To work",
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("Entry updated");
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty("edit"));
  });

  it("keeps the note's field while the note is being rewritten", async () => {
    const user = userEvent.setup();
    await open();

    const note = await screen.findByRole("textbox", { name: /^Note/ });
    await user.clear(note);

    expect(note).toBeInTheDocument();
    expect(note).toHaveFocus();
    await user.type(note, "Home");
    expect(note).toHaveValue("Home");
  });

  it.each([
    ["the server's until the page takes over", false, "2027-01"],
    ["the person's once it has", true, "2026-12"],
  ])("looks in %s month when the address has none", async (_, hydrated, asked) => {
    vi.setSystemTime(new Date("2027-01-01T01:00:00.000Z"));
    page.hydrated = hydrated;
    await open();

    await waitFor(() => expect(api.getDashboard).toHaveBeenCalledWith({ month: asked }));
  });

  it("stays on the month when the entry does", async () => {
    const { router } = await open();

    await moveTo("2026-12-05");

    await waitFor(() => expect(router.state.location.search).toEqual({}));
  });

  it("shows the month the entry moved to, when a link opened the sheet", async () => {
    const { router } = await open();
    const length = router.history.length;

    await moveTo("2026-11-05");

    await waitFor(() => expect(router.state.location.search).toEqual({ month: "2026-11" }));
    expect(router.history.length).toBe(length);
  });

  it("shows the month the entry moved to, with Back as it was before editing", async () => {
    const { router } = await open("/groups");
    await router.navigate({ to: "/wallet" });
    await router.navigate({
      to: "/wallet",
      search: { edit: "taxi" } as never,
      state: { addSheet: true },
    });

    await moveTo("2026-11-05");

    await waitFor(() => expect(router.state.location.search).toEqual({ month: "2026-11" }));
    expect(router.state.location.pathname).toBe("/wallet");
    router.history.back();
    await waitFor(() => expect(router.state.location.pathname).toBe("/groups"));
  });

  it("can turn it into income", async () => {
    const user = userEvent.setup();
    await open();

    await user.click(await screen.findByTestId("entry-type-income"));
    await user.click(screen.getByTestId("entry-submit"));

    await waitFor(() =>
      expect(api.updateEntry).toHaveBeenCalledWith(
        expect.objectContaining({ type: "income", category: "income_other" }),
      ),
    );
  });

  it("offers no group and no repeat", async () => {
    await open();

    await screen.findByTestId("entry-amount");
    expect(screen.queryByText("Does it repeat?")).not.toBeInTheDocument();
    expect(screen.queryByText("Where does it go?")).not.toBeInTheDocument();
  });

  it("looks for it in the month in the address", async () => {
    await open("/wallet?month=2026-11&edit=taxi");

    await screen.findByTestId("entry-amount");
    expect(api.getDashboard).toHaveBeenLastCalledWith({
      month: "2026-11",
      currentMonth: "2026-12",
    });
  });

  it.each([
    ["is not in the month", []],
    ["was not added by hand", [{ ...taxi, source: "group_expense" }]],
  ])("says so when the entry %s", async (_, entries) => {
    show(entries);
    await open();

    expect(await screen.findByText("That entry is not in this month.")).toBeInTheDocument();
  });

  it("offers to try again when the month does not load", async () => {
    const user = userEvent.setup();
    api.getDashboard.mockRejectedValueOnce(new Error("offline"));
    await open();

    await user.click(await screen.findByRole("button", { name: /try again/i }));

    expect(await screen.findByTestId("entry-amount")).toHaveValue("18.50");
  });

  it("stays open and reports a failed save", async () => {
    const user = userEvent.setup();
    const error = new Error("Database is read only");
    api.updateEntry.mockRejectedValue(error);
    const { router } = await open();

    await user.click(await screen.findByTestId("entry-submit"));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not update the entry"));
    expect(captureException).toHaveBeenCalledWith(error, { source: "wallet:updateEntry" });
    expect(router.state.location.search).toHaveProperty("edit", "taxi");
  });

  it("is not opened on the recurring tab, where the address names a bill", async () => {
    await open("/wallet?tab=recurring&edit=taxi");

    expect(await screen.findByText("That recurring bill is no longer here.")).toBeInTheDocument();
    expect(screen.queryByTestId("entry-submit")).not.toBeInTheDocument();
  });
});
