import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useTranslations } from "@rakoi/i18n";
import { groupDetailQueryOptions } from "@/hooks/use-group-detail";
import { useGroups } from "@/hooks/use-groups";
import { AddForm } from "./add-form";
import type { Creation, Repeat } from "./add-model";
import { formMembers } from "./form-members";
import { formStyles } from "./form-styles";
import { Failure } from "./sheet-states";
import { useCreationMutations } from "./use-creation-mutations";
import { useExpenseMutations } from "./use-expense-mutations";
import type { SavedTo } from "./use-add-sheet";

type NewEntryProps = {
  /** The group on screen, preselected. */
  routeGroupId: string | undefined;
  initialRepeat: Repeat;
  onSaved: (savedTo: SavedTo) => void;
  onDirtyChange: (dirty: boolean) => void;
};

/** A new expense, income, bill or recurring item: where it goes, and saving it. */
export function NewEntry({ routeGroupId, initialRepeat, onSaved, onDirtyChange }: NewEntryProps) {
  const t = useTranslations("addSheet");
  // Read once: saving moves the screen while the sheet is still on it.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [onWallet] = useState(() => pathname.startsWith("/wallet"));
  const groupList = useGroups();
  const groups = (groupList.data?.data ?? []).filter(
    (group) => !group.archivedAt || group.id === routeGroupId,
  );
  const listFailed = !groupList.isFetching && (groupList.isError || !!groupList.data?.error);
  const noGroups = !!groupList.data && !groupList.data.error && groups.length === 0;

  const [pickedGroup, setPickedGroup] = useState<string | null>(null);
  const [pickedWallet, setPickedWallet] = useState<boolean | null>(null);
  const groupId =
    pickedGroup ?? routeGroupId ?? (!onWallet && groups.length === 1 ? groups[0]!.id : null);
  const toWallet = pickedWallet ?? (!routeGroupId && (onWallet || noGroups));

  const detail = useQuery({
    ...groupDetailQueryOptions(groupId ?? ""),
    ...(!groupId && { enabled: false }),
    meta: { reportsOwnErrors: true },
  });
  const data = detail.data?.data ?? undefined;
  const { create, addPerson } = useExpenseMutations();
  const { entry, bill, recurring } = useCreationMutations();

  const failure = () => {
    if (!groupId) return undefined;
    const failed = detail.isError || (!!detail.data && !detail.data.data);
    return failed && !detail.isFetching ? (
      <Failure message={t("groupFailed")} onRetry={() => void detail.refetch()} />
    ) : undefined;
  };

  // My wallet does not depend on the groups, so their trouble stays with their chips.
  const groupsState = () => {
    if (listFailed) {
      return <Failure message={t("groupsFailed")} onRetry={() => void groupList.refetch()} />;
    }
    return groupList.isPending && (toWallet || !groupId) ? (
      <p role="status" {...stylex.props(formStyles.note)}>
        {t("loading")}
      </p>
    ) : undefined;
  };

  const save = (creation: Creation) => {
    if (creation.kind === "entry") {
      entry.mutate(creation.entry, { onSuccess: () => onSaved({ screen: "wallet" }) });
    } else if (creation.kind === "bill") {
      bill.mutate(creation.bill, { onSuccess: () => onSaved({ screen: "bills" }) });
    } else if (groupId) {
      recurring.mutate(
        { groupId, config: creation.config },
        { onSuccess: () => onSaved({ groupId }) },
      );
    }
  };

  return (
    <AddForm
      members={data ? formMembers(data, t("unnamed")) : undefined}
      currentMemberId={data?.currentMemberId ?? ""}
      isAdmin={
        data && data.members.find((member) => member.id === data.currentMemberId)?.role === "admin"
      }
      currency={
        data?.group.currencyCode ??
        groups.find((group) => group.id === groupId)?.currencyCode ??
        "PEN"
      }
      groups={groups}
      groupId={groupId}
      onPickGroup={(id) => {
        setPickedGroup(id);
        setPickedWallet(false);
      }}
      toWallet={toWallet}
      onPickWallet={() => setPickedWallet(true)}
      groupsState={groupsState()}
      initialRepeat={initialRepeat}
      failure={failure()}
      isPending={create.isPending || entry.isPending || bill.isPending || recurring.isPending}
      isRefreshing={detail.isFetching}
      onSubmit={(expense) => {
        if (!groupId) return;
        create.mutate({ groupId, expense }, { onSuccess: () => onSaved({ groupId }) });
      }}
      onCreate={save}
      onAddPerson={async (name) => {
        if (groupId) await addPerson(groupId, name);
      }}
      onDirtyChange={onDirtyChange}
    />
  );
}
