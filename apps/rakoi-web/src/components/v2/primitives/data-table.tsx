import type { ComponentProps, MouseEventHandler, ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Table, TableBody, TableFooter, TableHeader, TableRow } from "@rakoi/web-ui/v2";

const NARROW = "@media (max-width: 560px)";

const styles = stylex.create({
  table: {
    color: colors.foreground,
    fontFamily: typography.fontSans,
    fontSize: 15,
    fontVariantNumeric: "tabular-nums",
    lineHeight: 1.4,
  },
  minWidth: (minWidth: number) => ({ minWidth }),
  row: {
    backgroundColor: "transparent",
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  clickableRow: {
    backgroundColor: { default: "transparent", ":hover": colors.secondary },
    cursor: "pointer",
  },
  footer: {
    backgroundColor: "transparent",
    borderTopWidth: 0,
  },
  // The first and last cells sit flush with the text above and below the table.
  cell: {
    paddingBlock: 15,
    paddingLeft: { default: 8, ":first-child": 0 },
    paddingRight: { default: 8, ":last-child": 0 },
    textAlign: "left",
    verticalAlign: "middle",
    whiteSpace: "nowrap",
  },
  rowHeader: {
    fontWeight: 500,
  },
  headCell: {
    borderBottomColor: brand.borderStrong,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    color: colors.mutedForeground,
    fontSize: 14,
    fontWeight: 500,
    paddingBlock: 10,
  },
  footerCell: {
    borderTopColor: brand.borderStrong,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    fontWeight: 700,
    paddingBlock: 14,
  },
  numeric: {
    textAlign: "right",
  },
  // For a column the phone has no room for: the row says it another way there.
  wideOnly: {
    display: { default: "table-cell", [NARROW]: "none" },
  },
});

export type DataTableProps = {
  /** The accessible name of the table. */
  label: string;
  /** Below this width the table scrolls sideways instead of squeezing. */
  minWidth?: number;
  children: ReactNode;
};

/** The app's table: quiet header, hairline rows, figures aligned on the right. */
export function DataTable({ label, minWidth = 460, children }: DataTableProps) {
  return (
    <Table aria-label={label} style={[styles.table, styles.minWidth(minWidth)]}>
      {children}
    </Table>
  );
}

export const DataTableHeader = ({ children }: { children: ReactNode }) => (
  <TableHeader>{children}</TableHeader>
);

export const DataTableBody = ({ children }: { children: ReactNode }) => (
  <TableBody>{children}</TableBody>
);

export const DataTableFooter = ({ children }: { children: ReactNode }) => (
  <TableFooter style={styles.footer}>{children}</TableFooter>
);

export const DataTableRow = ({
  children,
  onClick,
  testId,
}: {
  children: ReactNode;
  testId?: string;
  /** A shortcut for the pointer; the row still needs a link or a button. */
  onClick?: MouseEventHandler<HTMLTableRowElement>;
}) => (
  <TableRow
    data-testid={testId}
    onClick={onClick}
    style={[styles.row, onClick && styles.clickableRow]}
  >
    {children}
  </TableRow>
);

type CellProps = Omit<ComponentProps<"td">, "className" | "style"> & {
  numeric?: boolean;
  /** Hidden on a narrow phone. */
  wideOnly?: boolean;
};

export function DataTableHeadCell({ numeric, wideOnly, ...props }: CellProps) {
  return (
    <th
      scope="col"
      {...props}
      {...stylex.props(
        styles.cell,
        styles.headCell,
        numeric && styles.numeric,
        wideOnly && styles.wideOnly,
      )}
    />
  );
}

export function DataTableCell({
  numeric,
  header,
  footer,
  wideOnly,
  ...props
}: CellProps & { header?: boolean; footer?: boolean }) {
  const Cell = header ? "th" : "td";
  return (
    <Cell
      scope={header ? "row" : undefined}
      {...props}
      {...stylex.props(
        styles.cell,
        header && styles.rowHeader,
        footer && styles.footerCell,
        numeric && styles.numeric,
        wideOnly && styles.wideOnly,
      )}
    />
  );
}
