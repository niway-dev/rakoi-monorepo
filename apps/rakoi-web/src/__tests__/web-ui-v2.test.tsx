import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  SidebarMenuSkeleton,
  Toaster,
  toast,
} from "@rakoi/web-ui/v2";

// New screens import `@rakoi/web-ui/v2`, which ships TypeScript source: this app
// compiles it, with its own StyleX config and module resolution.
describe("@rakoi/web-ui/v2 in rakoi-web", () => {
  it("renders a Button with its StyleX classes compiled", () => {
    render(<Button>Save</Button>);

    expect(screen.getByRole("button", { name: "Save" }).className).toMatch(/^x[0-9a-z]+( |$)/);
  });

  it("opens a Dialog", async () => {
    render(
      <Dialog>
        <DialogTrigger render={<Button>Open dialog</Button>} />
        <DialogContent>
          <DialogTitle>Delete group</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open dialog" }));

    expect(await screen.findByRole("dialog", { name: "Delete group" })).toBeInTheDocument();
  });

  it("opens a Select and lists its options", async () => {
    render(
      <Select defaultValue="PEN">
        <SelectTrigger aria-label="Currency">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="PEN">PEN</SelectItem>
          <SelectItem value="USD">USD</SelectItem>
        </SelectContent>
      </Select>,
    );
    fireEvent.click(screen.getByRole("combobox", { name: "Currency" }));

    expect(await screen.findByRole("option", { name: "USD" })).toBeInTheDocument();
  });

  it("opens a Sheet", async () => {
    render(
      <Sheet>
        <SheetTrigger render={<Button>Open sheet</Button>} />
        <SheetContent>
          <SheetTitle>Add expense</SheetTitle>
        </SheetContent>
      </Sheet>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open sheet" }));

    expect(await screen.findByRole("dialog", { name: "Add expense" })).toBeInTheDocument();
  });

  it("shows a toast", async () => {
    render(<Toaster />);
    act(() => {
      toast.error("Could not save");
    });

    expect(await screen.findByText("Could not save")).toBeInTheDocument();
  });

  it("renders the sidebar skeleton with the same width on every render", () => {
    const random = vi.spyOn(Math, "random").mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);

    expect(renderToString(<SidebarMenuSkeleton />)).toBe(renderToString(<SidebarMenuSkeleton />));
    random.mockRestore();
  });
});
