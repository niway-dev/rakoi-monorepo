import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import type { BalancesData, GroupMember } from "@rakoi/api-contract";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button, Skeleton } from "@rakoi/web-ui/v2";
import { PersonRow } from "../../primitives/person-row";
import { SectionHeader } from "../../primitives/section-header";
import { formatShellMoney } from "../../shell/money";
import { LoadFailure } from "../load-failure";
import { DisputeSheet } from "./dispute-sheet";
import { PaymentHistory } from "./payment-history";
import { PendingRow } from "./pending-row";
import { RecordSheet } from "./record-sheet";
import { buildSettleUp, type DebtRow, type PaymentEntry, type SettleUp } from "./settle-model";

const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  list: {
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
  pending: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
  note: {
    color: colors.mutedForeground,
    margin: 0,
  },
  record: {
    flexShrink: 0,
    height: 44,
  },
  loading: {
    height: 68,
    width: "100%",
  },
});

export type SettleUpSectionProps = {
  groupId: string;
  groupCurrency: string;
  currentMemberId: string;
  members: ReadonlyArray<GroupMember>;
  /** How each person is called on the screen, by member id. */
  names: ReadonlyMap<string, string>;
  data: BalancesData | undefined;
  status: "loading" | "ready" | "failed";
  onRetry: () => void;
};

const sameDebt = (a: DebtRow, b: DebtRow) =>
  (Object.keys(a) as (keyof DebtRow)[]).every((field) => a[field] === b[field]);

export function SettleUpSection({ data, status, onRetry, ...props }: SettleUpSectionProps) {
  const t = useTranslations("settleUp");
  const model = data ? buildSettleUp(data, props) : null;

  return (
    <section {...stylex.props(styles.root)}>
      <SectionHeader title={t("title")} />
      {status === "loading" ? (
        <Skeleton style={styles.loading} />
      ) : !model?.debts ? (
        // Without the figures there is no saying that nobody owes anything.
        <LoadFailure message={t("failed")} onRetry={onRetry} />
      ) : (
        <Settling {...props} model={{ ...model, debts: model.debts }} />
      )}
    </section>
  );
}

function Settling({
  groupId,
  currentMemberId,
  members,
  names,
  model,
}: Omit<SettleUpSectionProps, "data" | "status" | "onRetry"> & {
  model: SettleUp & { debts: DebtRow[] };
}) {
  const t = useTranslations("settleUp");
  const { debts, awaitingMe, history } = model;
  // The last figures the sheet showed, for when it slides away or the debt goes.
  const [recording, setRecording] = useState<{ debt: DebtRow; open: boolean } | null>(null);
  const [disputing, setDisputing] = useState<{ payment: PaymentEntry; open: boolean } | null>(null);

  // An open sheet follows the balances, so a retry never sends old figures.
  const live = recording?.open ? debts.find((debt) => debt.key === recording.debt.key) : undefined;
  if (live && !sameDebt(live, recording!.debt)) setRecording({ debt: live, open: true });
  const recorded = live ?? recording?.debt;

  const hasNoAccount = (id: string) =>
    members.find((member) => member.id === id)?.isOffline === true;
  const nameOf = (id: string, fallback: string) => names.get(id) ?? fallback;
  const describe = (fromId: string, fromName: string, toId: string, toName: string) => {
    if (toId === currentMemberId) return t("toYou", { name: nameOf(fromId, fromName) });
    if (fromId === currentMemberId) return t("youTo", { name: nameOf(toId, toName) });
    return t("between", { from: nameOf(fromId, fromName), to: nameOf(toId, toName) });
  };
  const otherOf = (debt: DebtRow) =>
    debt.role === "creditor" || debt.role === null
      ? { id: debt.fromId, name: debt.fromName }
      : { id: debt.toId, name: debt.toName };
  const fullName = (id: string, fallback: string) =>
    members.find((member) => member.id === id)?.displayName ?? fallback;
  const severalCurrencies = new Set(debts.map((debt) => debt.currency)).size > 1;

  return (
    <>
      {awaitingMe.length > 0 && (
        <ul {...stylex.props(styles.pending)}>
          {awaitingMe.map((payment) => (
            <li key={payment.id}>
              <PendingRow
                groupId={groupId}
                payment={payment}
                name={nameOf(payment.debtorId, payment.debtorName)}
                onDispute={() => setDisputing({ payment, open: true })}
              />
            </li>
          ))}
        </ul>
      )}

      {severalCurrencies && (
        <p data-testid="currency-balances-panel" {...stylex.props(styles.note)}>
          {t("eachCurrency")}
        </p>
      )}

      {debts.length === 0 ? (
        awaitingMe.length === 0 && <p {...stylex.props(styles.note)}>{t("allSettled")}</p>
      ) : (
        <ul {...stylex.props(styles.list)}>
          {debts.map((debt) => {
            const who = describe(debt.fromId, debt.fromName, debt.toId, debt.toName);
            const figure = formatShellMoney(debt.amountMinor, debt.currency);
            const other = otherOf(debt);
            return (
              <li key={debt.key} data-testid="debt-row">
                <PersonRow
                  keepDivider
                  avatarName={fullName(other.id, other.name)}
                  name={who}
                  figure={figure}
                  secondary={
                    debt.role === "debtor" && debt.pendingMinor > 0
                      ? t(hasNoAccount(debt.toId) ? "waitingNoAccount" : "waiting", {
                          name: nameOf(debt.toId, debt.toName),
                          amount: formatShellMoney(debt.pendingMinor, debt.currency),
                        })
                      : undefined
                  }
                  action={
                    debt.recordableMinor > 0 ? (
                      <Button
                        data-testid="settle-trigger"
                        // Starts with the visible word, so voice control finds it.
                        aria-label={t("recordLabel", { debt: who, amount: figure })}
                        onClick={() => setRecording({ debt, open: true })}
                        style={styles.record}
                      >
                        {t("record")}
                      </Button>
                    ) : undefined
                  }
                />
              </li>
            );
          })}
        </ul>
      )}

      {history.length > 0 && (
        <PaymentHistory
          payments={history}
          describe={(payment) =>
            describe(payment.debtorId, payment.debtorName, payment.creditorId, payment.creditorName)
          }
        />
      )}

      {recording && recorded && (
        <RecordSheet
          groupId={groupId}
          debt={recorded}
          gone={recording.open && !live}
          name={nameOf(otherOf(recorded).id, otherOf(recorded).name)}
          // The server words its reminders in soles, and only reaches members
          // who are still in the group and have an account.
          canRemindInApp={
            recorded.currency === "PEN" &&
            members.find((member) => member.id === recorded.fromId)?.isOffline === false
          }
          noAccount={hasNoAccount(recorded.toId)}
          open={recording.open}
          onOpenChange={(open) =>
            // Only for its own debt: a late answer must not close another's sheet.
            setRecording((current) =>
              current?.debt.key === recorded.key ? { ...current, open } : current,
            )
          }
        />
      )}
      {disputing && (
        <DisputeSheet
          groupId={groupId}
          payment={disputing.payment}
          name={nameOf(disputing.payment.debtorId, disputing.payment.debtorName)}
          open={disputing.open}
          onOpenChange={(open) =>
            setDisputing((current) =>
              current?.payment.id === disputing.payment.id ? { ...current, open } : current,
            )
          }
        />
      )}
    </>
  );
}
