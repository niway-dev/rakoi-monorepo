import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import type { ExpenseRow } from "@rakoi/api-contract";
import { groupBalancesQueryOptions } from "@/hooks/use-group-balances";
import { groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { AddForm } from "./add-form";
import { formMembers } from "./form-members";
import { formStyles } from "./form-styles";
import { Failure, SheetMessage } from "./sheet-states";
import type { SavedTo } from "./use-add-sheet";
import { useExpenseMutations } from "./use-expense-mutations";

type EditExpenseProps = {
  groupId: string;
  expenseId: string;
  onSaved: (savedTo: SavedTo) => void;
  onDirtyChange: (dirty: boolean) => void;
};

export function EditExpense({ groupId, expenseId, onSaved, onDirtyChange }: EditExpenseProps) {
  const t = useTranslations("addSheet");
  const meta = { reportsOwnErrors: true };
  const detail = useQuery({ ...groupDetailQueryOptions(groupId), meta });
  const balances = useQuery({ ...groupBalancesQueryOptions(groupId), meta });
  const data = detail.data?.data;
  const expenses = balances.data?.data?.expenses;
  const found = expenses?.find((expense) => expense.id === expenseId);
  const fetching = detail.isFetching || balances.isFetching;
  const { update, remove, addPerson } = useExpenseMutations();

  // What was on the server when the form opened. A later fetch must not
  // overwrite what is being typed.
  const [stored, setStored] = useState<ExpenseRow>();
  if (!stored && !fetching && data && found) setStored(found);

  if (!stored || !data) {
    return (
      <SheetMessage>
        {fetching ? (
          <p role="status" {...stylex.props(formStyles.note)}>
            {t("loading")}
          </p>
        ) : !data || !expenses ? (
          <Failure
            message={t("groupFailed")}
            onRetry={() => {
              void detail.refetch();
              void balances.refetch();
            }}
          />
        ) : (
          <>
            <p {...stylex.props(formStyles.label)}>{t("notFound")}</p>
            <p {...stylex.props(formStyles.note)}>{t("notFoundDesc")}</p>
          </>
        )}
      </SheetMessage>
    );
  }

  return (
    <AddForm
      members={formMembers(data, t("unnamed"))}
      currentMemberId={data.currentMemberId}
      currency={stored.currencyCode ?? data.group.currencyCode}
      groups={[{ id: groupId, name: data.group.name }]}
      groupId={groupId}
      expense={stored}
      isPending={update.isPending || remove.isPending}
      isRefreshing={detail.isFetching}
      onSubmit={(expense) =>
        update.mutate({ groupId, expenseId, expense }, { onSuccess: () => onSaved({ groupId }) })
      }
      onAddPerson={(name) => addPerson(groupId, name)}
      onDelete={() =>
        remove.mutate({ groupId, expenseId }, { onSuccess: () => onSaved({ groupId }) })
      }
      isDeleting={remove.isPending}
      onDirtyChange={onDirtyChange}
    />
  );
}
