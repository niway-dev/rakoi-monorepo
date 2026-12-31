import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
