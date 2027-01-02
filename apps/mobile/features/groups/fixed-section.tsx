import { useMutationState, useQueryClient } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";

import { FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { Row } from "@/components/marea/row";
import { SectionHeading } from "@/components/marea/screen";
import { Loading, Notice } from "@/components/marea/states";
import { Switch } from "@/components/marea/switch";
import { groupKeys, useToggleRecurringConfig } from "@/features/expenses/hooks";
import type { GroupMember, RecurringConfig } from "@/features/expenses/types";
import { errorMessage } from "@/lib/error-message";

import { fixedListFailed, fixedListRetrying, fixedRows } from "./recurring";
import { clearFailedConfigToggles, configToggleKey, isConfigPending } from "./recurring-toggle";
import type { ToggleConfigVariables } from "./recurring-toggle";

/** The group's "Fijos": shown when it has any, or when they could not be read. */
export function FixedSection({
  groupId,
  query,
  members,
  currentMemberId,
  currency,
}: {
  groupId: string;
  query: UseQueryResult<RecurringConfig[]>;
  members: GroupMember[];
  currentMemberId: string;
  currency: string;
}) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const toggleConfig = useToggleRecurringConfig(groupId);
  const listKey = groupKeys.recurring(groupId);
  const pendingIds = new Set(
    useMutationState({
      filters: { mutationKey: configToggleKey(listKey), status: "pending" },
      select: (mutation) => (mutation.state.variables as ToggleConfigVariables | undefined)?.id,
    }),
  );
  const toggleErrors = useMutationState({
    filters: { mutationKey: configToggleKey(listKey), status: "error" },
    select: (mutation) => mutation.state.error,
  });
  const toggleError = toggleErrors[toggleErrors.length - 1];

  const rows = fixedRows({ configs: query.data ?? [], members, currentMemberId, currency, t });
  const failed = fixedListFailed(query);
  const [failedBefore, setFailedBefore] = useState(false);
  if (failed && !failedBefore) setFailedBefore(true);
  const retrying = fixedListRetrying(query, failedBefore);
  if (rows.length === 0 && !failed && !retrying) return null;

  function retry() {
    clearFailedConfigToggles(qc, listKey);
    return query.refetch();
  }

  function toggle(id: string, active: boolean) {
    // The client knows at once; the disabled switch only on the next render.
    if (isConfigPending(qc, listKey, id)) return;
    clearFailedConfigToggles(qc, listKey);
    toggleConfig.mutate({ id, active: !active });
  }

  return (
    <>
      <SectionHeading top={6}>{t.group.fixed}</SectionHeading>
      {failed ? (
        <Notice action={t.common.retry} onAction={retry}>
          {errorMessage(query.error, t.group.fixedLoadError, t)}
        </Notice>
      ) : null}
      {retrying ? <Loading /> : null}
      {toggleError ? (
        <FormError>{errorMessage(toggleError, t.wallet.fixedToggleError, t)}</FormError>
      ) : null}
      {rows.map((row, i) => (
        <Row
          key={row.id}
          title={row.title}
          caption={row.caption}
          minHeight={60}
          last={i === rows.length - 1}
          right={
            row.toggleLabel ? (
              <Switch
                checked={row.active}
                label={row.toggleLabel}
                // Not over an old answer that could not be refreshed, as in Billetera.
                disabled={failed || pendingIds.has(row.id)}
                onValueChange={() => toggle(row.id, row.active)}
              />
            ) : null
          }
        />
      ))}
    </>
  );
}
