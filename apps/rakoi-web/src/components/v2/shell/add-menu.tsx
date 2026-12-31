import * as stylex from "@stylexjs/stylex";
import { Link, useParams } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@rakoi/web-ui/v2";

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
    textDecorationLine: "none",
    width: "100%",
  },
  menu: {
    fontFamily: typography.fontSans,
    lineHeight: 1.4,
    width: "var(--anchor-width)",
  },
  item: {
    minHeight: 44,
    overflowWrap: "anywhere",
  },
});

/**
 * The one "Add" button. While a group is open it adds an expense there;
 * anywhere else it asks between the wallet and each group.
 */
export function AddMenu({ groups }: { groups: ReadonlyArray<{ id: string; name: string }> }) {
  const t = useTranslations();
  const { groupId } = useParams({ strict: false });
  const label = (
    <>
      <Plus size={20} aria-hidden="true" />
      {t("shell.add")}
    </>
  );

  if (groupId) {
    return (
      <Button
        variant="outline"
        nativeButton={false}
        style={styles.button}
        data-testid="add-expense"
        render={<Link to="/groups/$groupId/expenses/new" params={{ groupId }} />}
      >
        {label}
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" style={styles.button} />}>
        {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent style={styles.menu}>
        <DropdownMenuItem style={styles.item} render={<Link to="/wallet" />}>
          {t("shell.addWalletEntry")}
        </DropdownMenuItem>
        {groups.map((group) => (
          <DropdownMenuItem
            key={group.id}
            style={styles.item}
            render={<Link to="/groups/$groupId/expenses/new" params={{ groupId: group.id }} />}
          >
            {t("shell.addGroupExpense", { name: group.name })}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
