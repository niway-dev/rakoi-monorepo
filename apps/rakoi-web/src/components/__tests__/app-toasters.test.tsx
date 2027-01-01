import { describe, it, expect, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { toast } from "@rakoi/web-ui";

import { createQueryClient } from "@/lib/query-client";
import { AppToasters } from "../app-toasters";

vi.mock("@rakoi/i18n", async () => {
  const es: Record<string, unknown> = (
    await import("../../../../../packages/i18n/messages/es.json")
  ).default;
  return {
    useTranslations: (namespace: string) => (key: string) =>
      (es[namespace] as Record<string, string>)[key],
  };
});
vi.mock("@/lib/analytics", () => ({ captureException: vi.fn() }));

describe("<AppToasters />", () => {
  it("shows a toast", async () => {
    render(<AppToasters />);
    act(() => {
      toast.error("Invalid email or password");
    });
    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
  });

  it("shows a failed query in the reader's language", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AppToasters />);
    await act(() =>
      createQueryClient().prefetchQuery({
        queryKey: ["anything"],
        queryFn: () => Promise.reject(new Error("down")),
        retry: false,
      }),
    );

    expect(await screen.findByText("Algo salió mal")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
  });
});
