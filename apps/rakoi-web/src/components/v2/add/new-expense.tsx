import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "@rakoi/i18n";
import { groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { useGroups } from "@/hooks/use-groups";
import { ExpenseForm } from "./expense-form";
import { formMembers } from "./form-members";
import { formStyles } from "./form-styles";
import { Failure, SheetMessage } from "./sheet-states";
import { useExpenseMutations } from "./use-expense-mutations";

type NewExpenseProps = {
  /** The group on screen, preselected. */
  routeGroupId: string | undefined;
  onSaved: (groupId: string) => void;
  onDirtyChange: (dirty: boolean) => void;
};

export function NewExpense({ routeGroupId, onSaved, onDirtyChange }: NewExpenseProps) {
  const t = useTranslations("addSheet");
  const groupList = useGroups();
  const groups = (groupList.data?.data ?? []).filter(
    (group) => !group.archivedAt || group.id === routeGroupId,
  );
  const [picked, setPicked] = useState<string | null>(null);
  const groupId = picked ?? routeGroupId ?? (groups.length === 1 ? groups[0]!.id : null);

  const detail = useQuery({
    ...groupDetailQueryOptions(groupId ?? ""),
    ...(!groupId && { enabled: false }),
    meta: { reportsOwnErrors: true },
  });
  const data = detail.data?.data ?? undefined;
  const { create, addPerson } = useExpenseMutations();

  const failure = () => {
    if (groupId) {
      const failed = detail.isError || (!!detail.data && !detail.data.data);
      return failed && !detail.isFetching ? (
        <Failure message={t("groupFailed")} onRetry={() => void detail.refetch()} />
      ) : undefined;
    }
    return undefined;
  };

  // Without a list there is nothing to pick, unless the screen says which group.
  const listFailed = !groupList.isFetching && (groupList.isError || !!groupList.data?.error);
  if (!groupId && listFailed) {
    return (
      <SheetMessage>
        <Failure message={t("groupsFailed")} onRetry={() => void groupList.refetch()} />
      </SheetMessage>
    );
  }
  if (!groupId && groupList.isPending) {
    return (
      <SheetMessage>
        <p role="status" {...stylex.props(formStyles.note)}>
          {t("loading")}
        </p>
      </SheetMessage>
    );
  }

  return (
    <ExpenseForm
      members={data ? formMembers(data, t("unnamed")) : undefined}
      currentMemberId={data?.currentMemberId ?? ""}
      currency={
        data?.group.currencyCode ??
        groups.find((group) => group.id === groupId)?.currencyCode ??
        "PEN"
      }
      groups={groups}
      groupId={groupId}
      onPickGroup={setPicked}
      failure={failure()}
      isPending={create.isPending}
      isRefreshing={detail.isFetching}
      onSubmit={(expense) => {
        if (!groupId) return;
        create.mutate({ groupId, expense }, { onSuccess: () => onSaved(groupId) });
      }}
      onAddPerson={async (name) => {
        if (groupId) await addPerson(groupId, name);
      }}
      onDirtyChange={onDirtyChange}
    />
  );
}
