import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Sidebar,
  SidebarContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@rakoi/web-ui/components/ui/sidebar";

const setViewport = (width: number) => {
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("matchMedia", () => ({
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
};

const App = () => (
  <SidebarProvider>
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton>Settings</SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarContent>
    </Sidebar>
    <SidebarTrigger aria-label="Toggle navigation" />
  </SidebarProvider>
);

const state = () => document.querySelector('[data-slot="sidebar"]')?.getAttribute("data-state");

describe("Sidebar", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("collapses and expands from the trigger and the keyboard shortcut", () => {
    setViewport(1280);
    render(<App />);
    expect(state()).toBe("expanded");
    fireEvent.click(screen.getByRole("button", { name: "Toggle navigation" }));
    expect(state()).toBe("collapsed");
    fireEvent.keyDown(window, { key: "b", metaKey: true });
    expect(state()).toBe("expanded");
  });

  it("opens in a dialog on a phone", async () => {
    setViewport(390);
    render(<App />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Toggle navigation" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Settings");
  });
});
