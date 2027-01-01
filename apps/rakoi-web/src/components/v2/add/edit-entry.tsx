import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useTranslations } from "@rakoi/i18n";
import type { LedgerEntryRow } from "@rakoi/api-contract";
import { CURRENCIES, LEDGER_ENTRY_SOURCE } from "@rakoi/domain/constants";
import { toast } from "@rakoi/web-ui/v2";
import { captureException } from "@/lib/analytics";
import { walletMonthOptions } from "@/hooks/use-wallet-dashboard";
import { orpc } from "@/lib/api-client";
import { parseMonth } from "../wallet/month-model";
import { useDays } from "../wallet/use-days";
import { AddForm } from "./add-form";
import { formStyles } from "./form-styles";
import { Failure, SheetMessage } from "./sheet-states";
import type { SavedTo } from "./use-add-sheet";

type EditEntryProps = {
  entryId: string;
  onSaved: (savedTo: SavedTo) => void;
  onDirtyChange: (dirty: boolean) => void;
};

/** A wallet entry added by hand, found in the month on screen. */
export function EditEntry({ entryId, onSaved, onDirtyChange }: EditEntryProps) {
  const t = useTranslations("addSheet");
  const tWallet = useTranslations("walletMonth");
  const queryClient = useQueryClient();
  const month = useSearch({
    strict: false,
    select: (search) => parseMonth((search as { month?: unknown }).month),
  });
  const { today } = useDays();
  const shown = month ?? today.slice(0, 7);
  const dashboard = useQuery(walletMonthOptions(shown));
  const entries = dashboard.data?.data?.recentEntries;
  // Entries that came from a group or a bill are changed where they came from.
  const found = entries?.find(
    (entry) => entry.id === entryId && entry.source === LEDGER_ENTRY_SOURCE.MANUAL,
  );

  // What was on the server when the form opened. A later fetch must not
  // overwrite what is being typed.
  const [stored, setStored] = useState<LedgerEntryRow>();
  if (!stored && !dashboard.isFetching && found) setStored(found);

  const update = useMutation(
    orpc.wallet.updateEntry.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.wallet.key() });
        toast.success(tWallet("updated"));
      },
      onError: (error: Error) => {
        captureException(error, { source: "wallet:updateEntry" });
        toast.error(tWallet("updateFailed"));
      },
    }),
  );

  if (!stored) {
    return (
      <SheetMessage>
        {dashboard.isFetching ? (
          <p role="status" {...stylex.props(formStyles.note)}>
            {t("loading")}
          </p>
        ) : !entries ? (
          <Failure message={tWallet("loadFailed")} onRetry={() => void dashboard.refetch()} />
        ) : (
          <p {...stylex.props(formStyles.note)}>{tWallet("entryMissing")}</p>
        )}
      </SheetMessage>
    );
  }

  return (
    <AddForm
      members={undefined}
      currentMemberId=""
      currency={CURRENCIES.PEN}
      groups={[]}
      groupId={null}
      entry={stored}
      isPending={update.isPending}
      isRefreshing={false}
      onSubmit={() => {}}
      onSaveEntry={(entry) => {
        const saved = entry.date.toISOString().slice(0, 7);
        update.mutate(
          { id: stored.id, ...entry, note: entry.note ?? null },
          {
            onSuccess: () =>
              onSaved({
                screen: "wallet",
                ...(saved !== shown && { month: saved }),
              }),
          },
        );
      }}
      onAddPerson={async () => {}}
      onDirtyChange={onDirtyChange}
    />
  );
}
