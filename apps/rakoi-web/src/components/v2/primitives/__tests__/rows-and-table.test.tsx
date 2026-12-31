import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
} from "../data-table";
import { PersonRow } from "../person-row";
import { SectionHeader } from "../section-header";

// Here, so a failing assertion cannot leak a stubbed global into the next test.
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("SectionHeader", () => {
  it("renders a second-level heading and its action", () => {
    render(<SectionHeader title="Expenses" action={<button type="button">Add</button>} />);

    expect(screen.getByRole("heading", { level: 2, name: "Expenses" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });
});

describe("PersonRow", () => {
  it("shows the person, the figure and the optional action", () => {
    render(
      <PersonRow
        name="Mateo to you"
        avatarName="Mateo Paz"
        figure="S/ 323.00"
        action={<button type="button">Record</button>}
      />,
    );

    expect(screen.getByText("Mateo to you")).toBeInTheDocument();
    expect(screen.getByText("S/ 323.00")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Record" })).toBeInTheDocument();
    // The initials repeat the name, so they stay out of the accessible text.
    expect(screen.getByText("MP").closest("[aria-hidden='true']")).not.toBeNull();
  });
});

describe("PersonRow picture", () => {
  it("shows the person's picture once it loads", async () => {
    // jsdom never loads images, so this one reports success as soon as it has a source.
    class LoadedImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      complete = false;
      naturalWidth = 0;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal("Image", LoadedImage);

    const { container } = render(
      <PersonRow name="Mateo Paz" avatarName="Mateo Paz" avatarImage="/mateo.png" />,
    );

    await waitFor(() =>
      expect(container.querySelector("img")).toHaveAttribute("src", "/mateo.png"),
    );
  });
});

describe("DataTable", () => {
  it("is a named table with column and row headers", () => {
    render(
      <DataTable label="Expenses">
        <DataTableHeader>
          <DataTableRow>
            <DataTableHeadCell>Concept</DataTableHeadCell>
            <DataTableHeadCell numeric>Total</DataTableHeadCell>
          </DataTableRow>
        </DataTableHeader>
        <DataTableBody>
          <DataTableRow>
            <DataTableCell header>Dinner</DataTableCell>
            <DataTableCell numeric>S/ 218.00</DataTableCell>
          </DataTableRow>
        </DataTableBody>
      </DataTable>,
    );

    expect(screen.getByRole("table", { name: "Expenses" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Total" })).toHaveAttribute("scope", "col");
    expect(screen.getByRole("rowheader", { name: "Dinner" })).toHaveAttribute("scope", "row");
    expect(screen.getByRole("cell", { name: "S/ 218.00" })).toBeInTheDocument();
  });
});
