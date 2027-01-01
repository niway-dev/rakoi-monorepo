import { describe, expect, it, vi } from "vitest";

vi.mock("@rakoi/web-ui", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/api-client", () => ({
  api: { groups: { listGroups: vi.fn().mockRejectedValue(new Error("down")) } },
  orpc: { inbox: { getPendingCount: { key: () => ["pending-count"] } } },
}));

import { toast } from "@rakoi/web-ui";
import { captureException } from "@/lib/analytics";
import { groupsQueryOptions } from "@/hooks/use-groups";
import { createQueryClient } from "../query-client";

describe("createQueryClient", () => {
  it("shows its own message when a query fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const client = createQueryClient();

    await client.prefetchQuery({
      queryKey: ["anything"],
      queryFn: () => Promise.reject(new Error("down")),
      retry: false,
    });

    expect(toast.error).toHaveBeenCalledOnce();
  });

  it("runs the failed query again from the toast's retry action", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(toast.error).mockClear();
    const client = createQueryClient();
    const queryFn = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue("ok");
    await client.prefetchQuery({ queryKey: ["anything"], queryFn, retry: false });

    const options = vi.mocked(toast.error).mock.calls[0]![1]!;
    options.action!.onClick({} as never);

    await vi.waitFor(() => expect(client.getQueryData(["anything"])).toBe("ok"));
    expect(queryFn).toHaveBeenCalledTimes(2);
  });

  // The sidebar and the groups screen say so themselves.
  it("adds no message for the group list, and still reports the failure", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const client = createQueryClient();

    await client.prefetchQuery(groupsQueryOptions());

    expect(toast.error).not.toHaveBeenCalled();
    expect(captureException).toHaveBeenCalledWith(expect.any(Error), expect.anything());
  });

  // Confirming a payment, paying a bill, answering a request: any of them can
  // change the sidebar's number, so none has to remember to say so.
  it.each([
    ["succeeds", () => Promise.resolve("done")],
    ["fails", () => Promise.reject(new Error("down"))],
  ])("counts what is waiting again when a mutation %s", async (_, mutationFn) => {
    const client = createQueryClient();
    const key = ["pending-count", { today: "2026-12-15" }];
    client.setQueryData(key, { data: { count: 2 }, error: null });

    await client
      .getMutationCache()
      .build(client, { mutationFn })
      .execute(undefined)
      .catch(() => {});

    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
  });
});
