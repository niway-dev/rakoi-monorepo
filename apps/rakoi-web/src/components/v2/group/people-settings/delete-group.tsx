import { useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { Trash2 } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import type { BalancesData, GroupDetail } from "@rakoi/api-contract";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Input,
  Label,
} from "@rakoi/web-ui/v2";
import { useDeleteGroup } from "@/hooks/use-delete-group";
import { dialogStyles } from "../../shell/dialog-styles";
import { formatShellMoney } from "../../shell/money";
import { buildSettleUp } from "../settle-up/settle-model";
import { sheetStyles } from "./styles";

const styles = stylex.create({
  lost: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
    margin: 0,
    paddingInlineStart: 20,
  },
});

type DeleteGroupProps = {
  group: GroupDetail;
  currentMemberId: string;
  data: BalancesData | undefined;
};

/** What the group's expenses add up to, one total per currency. */
function totalsByCurrency(data: BalancesData, groupCurrency: string): string[] {
  const totals = new Map<string, number>();
  for (const expense of data.expenses) {
    const currency = expense.currencyCode ?? groupCurrency;
    totals.set(currency, (totals.get(currency) ?? 0) + expense.amount);
  }
  return [...totals].map(([currency, amount]) => formatShellMoney(amount, currency));
}

/** One per debt and currency. */
function pendingDebts(data: BalancesData, currentMemberId: string, groupCurrency: string) {
  const { debts } = buildSettleUp(data, { currentMemberId, groupCurrency });
  // Unable to tell currencies apart, the legacy list still says something is owed.
  return (debts ?? data.simplifiedDebts).length;
}

/** Deleting asks for the group's name. The server allows only an admin to. */
export function DeleteGroup(props: DeleteGroupProps) {
  const t = useTranslations("peopleSettings");
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="link" style={sheetStyles.textButton} onClick={() => setOpen(true)}>
        <Trash2 size={18} aria-hidden="true" />
        {t("deleteGroup")}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent style={dialogStyles.content}>
          <DeleteForm {...props} />
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Mounted with the dialog, so the typed name starts empty every time. */
function DeleteForm({ group, currentMemberId, data }: DeleteGroupProps) {
  const t = useTranslations("peopleSettings");
  const tCommon = useTranslations("common");
  const remove = useDeleteGroup();
  const [typed, setTyped] = useState("");
  const confirmed = typed === group.name;

  const count = (one: string, many: string, value: number) =>
    value === 1 ? t(one as "personCountOne") : t(many as "personCount", { count: value });

  const debts = data ? pendingDebts(data, currentMemberId, group.currencyCode) : 0;
  const totals = data ? totalsByCurrency(data, group.currencyCode) : [];
  const expenses = count("expenseCountOne", "expenseCount", group.expenseCount);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (confirmed && !remove.isPending) remove.mutate(group.id);
  };

  return (
    <form {...stylex.props(dialogStyles.form)} onSubmit={submit}>
      <AlertDialogHeader>
        <AlertDialogTitle>{t("deleteTitle", { name: group.name })}</AlertDialogTitle>
        <AlertDialogDescription>{t("deleteDesc")}</AlertDialogDescription>
      </AlertDialogHeader>
      <ul {...stylex.props(styles.lost)}>
        <li>{count("personCountOne", "personCount", group.memberCount)}</li>
        <li>{totals.length > 0 ? `${expenses} (${totals.join(" + ")})` : expenses}</li>
        {debts > 0 && <li>{count("debtCountOne", "debtCount", debts)}</li>}
        <li>{t("balanceHistory")}</li>
      </ul>
      <div {...stylex.props(dialogStyles.field)}>
        <Label htmlFor="delete-group-name">{t("typeToConfirm", { name: group.name })}</Label>
        <Input
          id="delete-group-name"
          value={typed}
          autoComplete="off"
          style={dialogStyles.control}
          onChange={(event) => setTyped(event.target.value)}
        />
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel style={dialogStyles.button}>{tCommon("cancel")}</AlertDialogCancel>
        <Button
          type="submit"
          variant="destructive"
          style={dialogStyles.button}
          disabled={!confirmed || remove.isPending}
        >
          {remove.isPending ? t("deleting") : t("deleteGroup")}
        </Button>
      </AlertDialogFooter>
    </form>
  );
}
