import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocalDay } from "../local-day";

const zone = process.env.TZ;
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

describe("LocalDay", () => {
  it("ends on the viewer's day after hydrating a render from a UTC server", async () => {
    // 9 p.m. on the 29th in Lima.
    const element = <LocalDay iso="2026-12-30T02:00:00.000Z" locale="en" />;
    process.env.TZ = "UTC";
    const container = document.createElement("div");
    container.innerHTML = renderToString(element);

    process.env.TZ = "America/Lima";
    const onRecoverableError = vi.fn();
    await act(async () => {
      hydrateRoot(container, element, { onRecoverableError });
    });

    expect(container).toHaveTextContent("Dec 29");
    expect(onRecoverableError).not.toHaveBeenCalled();
  });
});
