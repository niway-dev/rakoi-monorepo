import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { GroupsShell } from "../groups-shell";
import { useGroupsShell } from "../use-groups-shell";

function ShellConsumer() {
  const { isMobile, open, close, openSidebar } = useGroupsShell();
  return (
    <div>
      <span data-testid="is-mobile">{String(isMobile)}</span>
      <span data-testid="is-open">{String(open)}</span>
      <button onClick={close}>close</button>
      <button onClick={openSidebar}>open</button>
    </div>
  );
}

describe("GroupsShell", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (q: string) => ({
      matches: false,
      media: q,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  it("renders sidebar and content side-by-side on desktop", () => {
    render(<GroupsShell sidebar={<aside>SIDEBAR</aside>} content={<main>CONTENT</main>} />);
    expect(screen.getByText("SIDEBAR")).toBeInTheDocument();
    expect(screen.getByText("CONTENT")).toBeInTheDocument();
  });

  it("exposes shell state to descendants via useGroupsShell", () => {
    render(<GroupsShell sidebar={<ShellConsumer />} content={<div>main</div>} />);
    expect(screen.getByTestId("is-mobile")).toHaveTextContent("false");
    expect(screen.getByTestId("is-open")).toHaveTextContent("true");
  });

  it("close() and openSidebar() toggle open state", () => {
    render(<GroupsShell sidebar={<ShellConsumer />} content={<div>main</div>} />);
    fireEvent.click(screen.getByText("close"));
    expect(screen.getByTestId("is-open")).toHaveTextContent("false");
    fireEvent.click(screen.getByText("open"));
    expect(screen.getByTestId("is-open")).toHaveTextContent("true");
  });
});
