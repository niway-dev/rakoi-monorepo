/** The sections whose heading takes the keyboard when a row has nothing left to offer. */
export type FocusSection = "movements" | "bills" | "recurring" | "now" | "later";

export const sectionHeading = (section: FocusSection) =>
  document.querySelector<HTMLElement>(`[data-focus-heading="${section}"]`);

/**
 * Keeps the keyboard's place when a change removes the control in use. Call it
 * before starting the change, and what it returns once the change has settled:
 * focus goes to the row's control, or else to the section's heading. Nothing
 * moves for someone who was not using the keyboard's focus, or has moved on.
 */
export function keepFocus(section: FocusSection, row?: string) {
  const from = document.activeElement;
  const held = from !== null && from !== document.body;

  return () => {
    if (!held) return;
    // The screen hears of a settled change one timer after this runs, so the
    // look waits for a second one: by then the new controls are in place.
    const look = () => {
      const active = document.activeElement;
      if (active && active !== document.body && !active.matches(":disabled")) return;
      const line = row ? document.querySelector(`[data-focus-row="${row}"]`) : null;
      const control =
        from instanceof HTMLElement && line?.contains(from) && !from.matches(":disabled")
          ? from
          : line?.querySelector<HTMLElement>("button:not(:disabled)");
      (control ?? sectionHeading(section))?.focus();
    };
    setTimeout(() => setTimeout(look));
  };
}
