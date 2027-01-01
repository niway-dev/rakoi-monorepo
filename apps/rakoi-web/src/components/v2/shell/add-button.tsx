import * as stylex from "@stylexjs/stylex";
import { Plus } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button } from "@rakoi/web-ui/v2";
import { useAddSheet } from "../add/use-add-sheet";

const styles = stylex.create({
  button: {
    backgroundColor: { default: colors.primary, ":hover": brand.surfaceHover },
    borderColor: colors.border,
    borderRadius: 16,
    color: brand.textAccent,
    fontSize: 17,
    fontWeight: 600,
    gap: 8,
    height: 56,
    width: "100%",
  },
});

/** The one "Add" button. The sheet it opens asks what and where. */
export function AddButton() {
  const t = useTranslations();
  const sheet = useAddSheet();

  return (
    <Button
      variant="outline"
      style={styles.button}
      aria-haspopup="dialog"
      data-testid="add-expense"
      // Lets the phone menu that holds it know to get out of the way.
      data-closes-menu=""
      onClick={sheet.show}
    >
      <Plus size={20} aria-hidden="true" />
      {t("shell.add")}
    </Button>
  );
}
