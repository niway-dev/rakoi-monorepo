import { describe, expect, it, vi } from "vitest";

vi.mock("@rakoi/web-ui", () => ({ toast: { error: vi.fn() } }));
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/api-client", () => ({
  api: { groups: { listGroups: vi.fn().mockRejectedValue(new Error("down")) } },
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
});
