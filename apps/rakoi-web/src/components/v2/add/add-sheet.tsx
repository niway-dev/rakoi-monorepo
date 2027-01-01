import { useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@rakoi/web-ui/v2";
import { sectionHeading } from "../wallet/keep-focus";
import { EditBill } from "./edit-bill";
import { EditEntry } from "./edit-entry";
import { EditExpense } from "./edit-expense";
import { NewEntry } from "./new-entry";
import { useAddSheet } from "./use-add-sheet";

const styles = stylex.create({
  content: {
    color: colors.foreground,
    fontFamily: typography.fontSans,
    fontSize: 16,
    gap: 0,
    lineHeight: 1.4,
    maxWidth: "100%",
    overflow: "hidden",
    padding: 0,
    width: 456,
  },
  header: {
    paddingBlock: "24px 12px",
    paddingInline: "clamp(16px, 7vw, 28px)",
  },
  title: {
    fontSize: 24,
    lineHeight: 1.3,
    paddingInlineEnd: 32,
  },
  hidden: {
    clipPath: "inset(50%)",
    height: 1,
    margin: 0,
    overflow: "hidden",
    position: "absolute",
    whiteSpace: "nowrap",
    width: 1,
  },
});

/** The one place to add from, over whatever screen is behind it. */
export function AddSheet() {
  const sheet = useAddSheet();
  const t = useTranslations("addSheet");
  const tCommon = useTranslations("common");
  // Focus goes to the sheet itself: on the first field it would raise the
  // keyboard on a phone.
  const panel = useRef<HTMLDivElement>(null);
  // A deleted bill takes its row with it, so focus cannot go back there.
  const billDeleted = useRef(false);
  const focusOnClose = () => {
    const deleted = billDeleted.current;
    billDeleted.current = false;
    return (deleted && sectionHeading("recurring")) || true;
  };

  // What is shown stays while the sheet slides away, after the address is clear.
  const current = {
    groupId: sheet.groupId,
    expenseId: sheet.expenseId,
    entryId: sheet.entryId,
    billId: sheet.billId,
    repeating: sheet.repeating,
  };
  const [shown, setShown] = useState(current);
  if (
    sheet.open &&
    (shown.groupId !== current.groupId ||
      shown.expenseId !== current.expenseId ||
      shown.entryId !== current.entryId ||
      shown.billId !== current.billId ||
      shown.repeating !== current.repeating)
  ) {
    setShown(current);
  }
  const { groupId, expenseId, entryId, billId, repeating } = shown;
  const [dirty, setDirty] = useState(false);

  return (
    <Sheet
      open={sheet.open}
      onOpenChange={(open) => !open && sheet.close()}
      // A stray press on the backdrop must not discard what was typed.
      disablePointerDismissal={dirty}
    >
      <SheetContent
        ref={panel}
        initialFocus={panel}
        finalFocus={focusOnClose}
        closeLabel={tCommon("close")}
        style={styles.content}
        data-testid="add-sheet"
      >
        <SheetHeader style={styles.header}>
          <SheetTitle style={styles.title}>
            {t(
              expenseId
                ? "editTitle"
                : entryId
                  ? "editEntryTitle"
                  : billId
                    ? "editBillTitle"
                    : "title",
            )}
          </SheetTitle>
          <SheetDescription style={styles.hidden}>{t("description")}</SheetDescription>
        </SheetHeader>
        {expenseId && groupId ? (
          <EditExpense
            key={expenseId}
            groupId={groupId}
            expenseId={expenseId}
            onSaved={sheet.finish}
            onDirtyChange={setDirty}
          />
        ) : entryId ? (
          <EditEntry
            key={entryId}
            entryId={entryId}
            onSaved={sheet.finish}
            onDirtyChange={setDirty}
          />
        ) : billId ? (
          <EditBill
            key={billId}
            billId={billId}
            onSaved={sheet.finish}
            onDeleted={() => {
              billDeleted.current = true;
            }}
            onDirtyChange={setDirty}
          />
        ) : (
          // What was chosen belongs to the address it was chosen under: Back
          // and Forward can change it with the sheet still open.
          <NewEntry
            key={`${groupId}:${repeating}`}
            routeGroupId={groupId}
            initialRepeat={repeating ? "monthly" : "none"}
            onSaved={sheet.finish}
            onDirtyChange={setDirty}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
