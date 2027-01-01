import { useId, useState, type FormEvent } from "react";
import * as stylex from "@stylexjs/stylex";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import type { PaidBillCardRow, PendingBillCardRow, RecurringBillRow } from "@rakoi/api-contract";
import {
  LEDGER_ENTRY_STATUS,
  LEDGER_ENTRY_TYPE,
  type Currency,
  type LedgerCategory,
} from "@rakoi/domain/constants";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  toast,
} from "@rakoi/web-ui/v2";
import { walletBillsOptions, walletMonthOptions } from "@/hooks/use-wallet-dashboard";
import { captureException } from "@/lib/analytics";
import { orpc } from "@/lib/api-client";
import { dialogStyles } from "../shell/dialog-styles";
import { formatShellMoney } from "../shell/money";
import { monthName } from "../wallet/month-model";
import { useDays } from "../wallet/use-days";
import { useWalletActions } from "../wallet/use-wallet-actions";
import { AmountCard, CardButton } from "./amount-card";
import { CurrencyPicker } from "./currency-picker";
import { formatAmountInput, sanitizeAmount, toMinor } from "./expense-model";
import { formStyles } from "./form-styles";
import { Failure, SheetMessage } from "./sheet-states";
import { sheetStyles } from "./sheet-styles";
import type { SavedTo } from "./use-add-sheet";
import { useReportDirty } from "./use-report-dirty";
import { WalletFields } from "./wallet-fields";

const styles = stylex.create({
  // A fieldset only to hold everything still at once.
  fields: {
    borderStyle: "none",
    display: "flex",
    flexDirection: "column",
    margin: 0,
    minWidth: 0,
    padding: 0,
  },
  fixed: {
    cursor: "default",
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
    paddingBlockStart: 16,
  },
  action: {
    height: 44,
  },
});

type EditBillProps = {
  billId: string;
  onSaved: (savedTo: SavedTo) => void;
  /** Runs before the sheet closes over a bill that is no longer there. */
  onDeleted: () => void;
  onDirtyChange: (dirty: boolean) => void;
};

/** One of my recurring bills, changed, paused, skipped for a month or deleted. */
export function EditBill({ billId, onSaved, onDeleted, onDirtyChange }: EditBillProps) {
  const t = useTranslations("addSheet");
  const tBill = useTranslations("walletRecurring");
  const bills = useQuery(walletBillsOptions());
  const list = bills.data?.data;
  const found = list?.find((bill) => bill.id === billId);

  // What was on the server when the form opened. A later fetch must not
  // overwrite what is being typed.
  const [stored, setStored] = useState<RecurringBillRow>();
  if (!stored && !bills.isFetching && found) setStored(found);

  if (!stored) {
    return (
      <SheetMessage>
        {bills.isFetching ? (
          <p role="status" {...stylex.props(formStyles.note)}>
            {t("loading")}
          </p>
        ) : !list ? (
          <Failure message={tBill("loadFailed")} onRetry={() => void bills.refetch()} />
        ) : (
          <p {...stylex.props(formStyles.note)}>{tBill("missing")}</p>
        )}
      </SheetMessage>
    );
  }

  return (
    <BillForm
      stored={stored}
      // Pausing changes the bill under the open form.
      active={(found ?? stored).active}
      onSaved={onSaved}
      onDeleted={onDeleted}
      onDirtyChange={onDirtyChange}
    />
  );
}

function BillForm({
  stored,
  active,
  onSaved,
  onDeleted,
  onDirtyChange,
}: {
  stored: RecurringBillRow;
  active: boolean;
  onSaved: (savedTo: SavedTo) => void;
  onDeleted: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const t = useTranslations("addSheet");
  const tBill = useTranslations("walletRecurring");
  const { locale } = useLocale();
  const queryClient = useQueryClient();
  const panelId = useId();
  const dayId = useId();
  const { today } = useDays();
  const month = today.slice(0, 7);
  const dashboard = useQuery(walletMonthOptions(month));

  const [amount, setAmount] = useState(() => formatAmountInput(stored.amount, stored.currency));
  const [currency, setCurrency] = useState(stored.currency as Currency);
  const [name, setName] = useState(stored.name);
  const [day, setDay] = useState(stored.dueDayOfMonth);
  const [picked, setPicked] = useState<LedgerCategory | null>(null);
  const [panel, setPanel] = useState<"currency" | "day" | null>(null);
  const toggle = (next: "currency" | "day") => setPanel((open) => (open === next ? null : next));

  const minor = toMinor(amount, currency);
  useReportDirty(
    name !== stored.name ||
      minor !== stored.amount ||
      currency !== stored.currency ||
      day !== stored.dueDayOfMonth ||
      (picked !== null && picked !== stored.category),
    onDirtyChange,
  );

  const changed = (done: string) => ({
    onSuccess: () => {
      toast.success(done);
      return queryClient.invalidateQueries({ queryKey: orpc.wallet.key() });
    },
  });
  // Saving and deleting close the sheet, which has nothing to wait for.
  const done = (message: string) => ({
    onSuccess: () => {
      void changed(message).onSuccess();
    },
  });
  const failed = (source: string, message: string) => (error: Error) => {
    captureException(error, { source: `wallet:${source}` });
    toast.error(message);
  };
  const update = useMutation(
    orpc.wallet.updateBill.mutationOptions({
      ...done(tBill("updated")),
      onError: failed("editBill", tBill("updateFailed")),
    }),
  );
  // Pending until the list is back, so the button never offers what is done.
  const pause = useMutation(
    orpc.wallet.updateBill.mutationOptions({
      ...changed(tBill("updated")),
      onError: failed("toggleBill", tBill("updateFailed")),
    }),
  );
  const remove = useMutation(
    orpc.wallet.deleteBill.mutationOptions({
      ...done(tBill("deleted")),
      onError: failed("deleteBill", tBill("deleteFailed")),
    }),
  );
  const actions = useWalletActions();

  // Done counts as busy: the sheet takes a moment to close.
  const saving = update.isPending || update.isSuccess;
  const deleting = remove.isPending || remove.isSuccess;
  const busy = saving || deleting;
  const ready = !!name.trim() && minor > 0;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    update.mutate(
      {
        id: stored.id,
        name: name.trim(),
        amount: minor,
        currency,
        category: picked ?? stored.category,
        dueDayOfMonth: day,
      },
      { onSuccess: () => onSaved({ screen: "bills" }) },
    );
  };

  const cards = dashboard.data?.data;
  const unpaid = cards?.pendingBills.find((card) => card.billId === stored.id);
  const paid = cards?.paidBills.find((card) => card.billId === stored.id);
  const thisMonth = monthName(month, locale);

  return (
    <form {...stylex.props(sheetStyles.form)} onSubmit={submit} noValidate>
      <div {...stylex.props(sheetStyles.body)}>
        <fieldset disabled={busy} {...stylex.props(styles.fields)}>
          <AmountCard
            question={tBill("amountQuestion")}
            amount={amount}
            currency={currency}
            onAmountChange={setAmount}
            testId="bill-amount"
          >
            <CardButton
              label={t(`in${currency}`)}
              expanded={panel === "currency"}
              controls={panelId}
              onClick={() => toggle("currency")}
            />
            <CardButton
              end
              label={tBill("onDay", { day: String(day) })}
              expanded={panel === "day"}
              controls={panelId}
              onClick={() => toggle("day")}
            />
          </AmountCard>

          {panel === "currency" && (
            <CurrencyPicker
              id={panelId}
              currency={currency}
              onPick={(next) => {
                setCurrency(next);
                setAmount((typed) => sanitizeAmount(typed, next) ?? "");
                setPanel(null);
              }}
            />
          )}
          {panel === "day" && (
            <div id={panelId}>
              <label htmlFor={dayId} {...stylex.props(formStyles.muted)}>
                {t("monthDay")}
              </label>{" "}
              <select
                id={dayId}
                value={day}
                {...stylex.props(formStyles.select)}
                onChange={(event) => setDay(Number(event.target.value))}
              >
                {Array.from({ length: 31 }, (_, index) => index + 1).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {day > 28 && <p {...stylex.props(formStyles.note)}>{t("billShortMonth")}</p>}
            </div>
          )}
          <MonthNotes
            month={month}
            unpaid={unpaid}
            paid={paid}
            currency={currency}
            loaded={!!cards}
          />

          <label {...stylex.props(sheetStyles.description)}>
            <span {...stylex.props(sheetStyles.descriptionLabel)}>{t("what")}</span>
            <input
              type="text"
              data-testid="bill-name"
              maxLength={500}
              autoComplete="off"
              value={name}
              {...stylex.props(sheetStyles.descriptionInput)}
              onChange={(event) => setName(event.target.value)}
            />
          </label>

          {/* Only monthly bills exist in the wallet, and they stay there. */}
          <div {...stylex.props(formStyles.choice, styles.fixed)}>
            <span {...stylex.props(formStyles.muted)}>{tBill("howOften")}</span>{" "}
            <span {...stylex.props(formStyles.value)}>{t("repeatMonthly")}</span>
          </div>
          <WalletFields
            type={LEDGER_ENTRY_TYPE.EXPENSE}
            category={picked ?? (stored.category as LedgerCategory)}
            onCategory={setPicked}
            note=""
          />
          <div {...stylex.props(formStyles.choice, styles.fixed)}>
            <span {...stylex.props(formStyles.muted)}>{t("where")}</span>{" "}
            <span {...stylex.props(formStyles.value)}>{t("myWallet")}</span>
          </div>

          <div {...stylex.props(styles.actions)}>
            {unpaid?.entryId && (
              <SkipButton
                entryId={unpaid.entryId}
                skipped={unpaid.status === LEDGER_ENTRY_STATUS.SKIPPED}
                month={thisMonth}
                actions={actions}
              />
            )}
            <Button
              variant="secondary"
              style={styles.action}
              // Not `disabled`, which would drop the keyboard's place.
              aria-disabled={pause.isPending}
              onClick={() => {
                if (!pause.isPending) pause.mutate({ id: stored.id, active: !active });
              }}
            >
              <PauseLabel active={active} />
            </Button>
          </div>
          {unpaid?.status === LEDGER_ENTRY_STATUS.PENDING && active && (
            <p {...stylex.props(formStyles.note)}>{tBill("pauseKeeps")}</p>
          )}

          <DeleteBill
            name={stored.name}
            isDeleting={deleting}
            onDelete={() => {
              if (deleting) return;
              remove.mutate(
                { id: stored.id },
                {
                  onSuccess: () => {
                    onDeleted();
                    onSaved({ screen: "bills" });
                  },
                },
              );
            }}
          />
        </fieldset>
      </div>

      <div {...stylex.props(sheetStyles.footer)}>
        <Button
          type="submit"
          variant="default"
          style={sheetStyles.submit}
          data-testid="bill-submit"
          disabled={!ready || busy}
        >
          {saving ? t("saving") : t("save")}
        </Button>
      </div>
    </form>
  );
}

/** What a change reaches: this month's card, and the months after. */
function MonthNotes({
  month,
  unpaid,
  paid,
  currency,
  loaded,
}: {
  month: string;
  unpaid: PendingBillCardRow | undefined;
  paid: PaidBillCardRow | undefined;
  /** As chosen in the form. */
  currency: Currency;
  loaded: boolean;
}) {
  const t = useTranslations("walletRecurring");
  const { locale } = useLocale();
  const name = monthName(month, locale);
  // An amount set for this month alone keeps it, and its currency.
  const override = !!unpaid && unpaid.amount !== unpaid.baseAmount;

  const scope = () => {
    if (!loaded) return t("scopeKeep");
    if (paid) return t("scopePaid");
    if (!unpaid) return t("scopeKeep");
    if (!override) return t("scopeUnpaid", { month: name });
    return t("scopeOverride", {
      month: name,
      amount: formatShellMoney(unpaid.amount, unpaid.currency),
    });
  };

  return (
    <>
      <p data-testid="bill-scope" {...stylex.props(formStyles.note)}>
        {scope()}
      </p>
      {/* The month's entry keeps the currency it was made in. */}
      {unpaid?.status === LEDGER_ENTRY_STATUS.PENDING &&
        !override &&
        unpaid.currency !== currency && (
          <p role="alert" {...stylex.props(formStyles.error)}>
            {t("currencyWarning", {
              month: name,
              currency: t(`name${unpaid.currency as Currency}`),
            })}
          </p>
        )}
    </>
  );
}

function SkipButton({
  entryId,
  skipped,
  month,
  actions: { skip, unskip },
}: {
  entryId: string;
  skipped: boolean;
  month: string;
  actions: ReturnType<typeof useWalletActions>;
}) {
  const t = useTranslations("walletRecurring");
  const pending = skip.isPending || unskip.isPending;

  return (
    <Button
      variant="secondary"
      style={styles.action}
      aria-disabled={pending}
      onClick={() => {
        if (!pending) (skipped ? unskip : skip).mutate({ id: entryId });
      }}
    >
      {t(skipped ? "includeMonth" : "skipMonth", { month })}
    </Button>
  );
}

function PauseLabel({ active }: { active: boolean }) {
  const t = useTranslations("wallet");
  return t(active ? "pause" : "activate");
}

function DeleteBill({
  name,
  isDeleting,
  onDelete,
}: {
  name: string;
  isDeleting: boolean;
  onDelete: () => void;
}) {
  const t = useTranslations("walletRecurring");
  const tAdd = useTranslations("addSheet");
  const tCommon = useTranslations("common");
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="link"
        style={formStyles.textButton}
        data-testid="bill-delete"
        onClick={() => setOpen(true)}
      >
        <Trash2 size={18} aria-hidden="true" />
        {t("delete")}
      </Button>
      {/* No backing out, by Escape either, once the request is on its way. */}
      <AlertDialog open={open} onOpenChange={(next) => !isDeleting && setOpen(next)}>
        <AlertDialogContent style={dialogStyles.content}>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteTitle", { name })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("deleteStops")}. {t("deleteKeeps")}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel style={dialogStyles.button} disabled={isDeleting}>
              {tCommon("cancel")}
            </AlertDialogCancel>
            <Button
              variant="destructive"
              style={dialogStyles.button}
              data-testid="bill-delete-confirm"
              disabled={isDeleting}
              onClick={onDelete}
            >
              {isDeleting ? tAdd("deleting") : t("delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
