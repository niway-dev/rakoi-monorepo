import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@rakoi/web-ui/v2";

const styles = stylex.create({
  list: {
    maxWidth: "100%",
    width: 232,
  },
  listWide: {
    alignSelf: "stretch",
    width: "100%",
  },
  // Longhands: a shorthand would lose to the tab's own `flexShrink`. Each option
  // is at least as wide as its label and they share what is left.
  option: {
    flexBasis: "auto",
    flexGrow: 1,
    paddingInline: 8,
  },
});

export type SegmentedControlProps<T extends string> = {
  /** The accessible name of the list of options. */
  label: string;
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: ReactNode; disabled?: boolean; testId?: string }>;
  /** Stretch across the container instead of the board's 232px. */
  wide?: boolean;
  /** Places the list, e.g. as the action of a section header. */
  renderList?: (list: ReactNode) => ReactNode;
  children?: ReactNode;
};

/** A few options of which one is on; arrow keys move and select. */
export function SegmentedControl<T extends string>({
  label,
  value,
  onValueChange,
  options,
  wide,
  renderList,
  children,
}: SegmentedControlProps<T>) {
  const list = (
    <TabsList activateOnFocus aria-label={label} style={[styles.list, wide && styles.listWide]}>
      {options.map((option) => (
        <TabsTrigger
          key={option.value}
          value={option.value}
          disabled={option.disabled}
          data-testid={option.testId}
          style={styles.option}
        >
          {option.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );

  return (
    <Tabs value={value} onValueChange={(next) => onValueChange(next as T)}>
      {renderList ? renderList(list) : list}
      {children}
    </Tabs>
  );
}

export const SegmentedPanel = TabsContent;
