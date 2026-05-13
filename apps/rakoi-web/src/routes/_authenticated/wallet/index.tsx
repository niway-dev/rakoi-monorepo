import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import { orpc } from "@/lib/api-client";
import { Button, Dialog, DialogContent, Input, Label } from "@rakoi/web-ui";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";
import { WalletTabBar } from "@/components/wallet-tab-bar";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useTranslations } from "@rakoi/i18n";
import {
  CURRENCY_INFO,
  CURRENCIES,
  LEDGER_ENTRY_TYPE,
  type Currency,
  type LedgerEntryType,
} from "@rakoi/domain/constants";
import type {
  LedgerEntryRow,
  WalletDashboardRow,
  PendingBillCardRow,
} from "@rakoi/api-contract";
import {
  DollarSign,
  Briefcase,
  Wallet2,
  UtensilsCrossed,
  Car,
  Play,
  Heart,
  Home,
  Zap,
  Settings,
  Users,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  AlertCircle,
  Check,
  Pencil,
  Trash2,
} from "lucide-react";

export function currentMonthStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export const Route = createFileRoute("/_authenticated/wallet/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      orpc.wallet.getDashboard.queryOptions({
        input: { month: currentMonthStr() },
      }),
    ),
  component: WalletPage,
});

// ── Category styling ────────────────────────────────────────────────────────

const CATEGORY_CONFIG: Record<
  string,
  { Icon: React.ElementType; bg: string; fg: string }
> = {
  salary: { Icon: DollarSign, bg: "bg-positive-muted", fg: "text-positive" },
  freelance: { Icon: Briefcase, bg: "bg-positive-muted", fg: "text-positive" },
  income_other: { Icon: Wallet2, bg: "bg-positive-muted", fg: "text-positive" },
  food: { Icon: UtensilsCrossed, bg: "bg-warning-muted", fg: "text-warning" },
  transport: { Icon: Car, bg: "bg-accent-muted", fg: "text-accent" },
  entertainment: { Icon: Play, bg: "bg-accent-muted", fg: "text-accent" },
  health: { Icon: Heart, bg: "bg-negative-muted", fg: "text-negative" },
  housing: { Icon: Home, bg: "bg-accent-muted", fg: "text-accent" },
  utilities: { Icon: Zap, bg: "bg-accent-muted", fg: "text-accent" },
  services: { Icon: Settings, bg: "bg-accent-muted", fg: "text-accent" },
  group_expense: { Icon: Users, bg: "bg-accent-muted", fg: "text-accent" },
  expense_other: {
    Icon: CreditCard,
    bg: "bg-surface",
    fg: "text-fg-secondary",
  },
};

export function CategoryIcon({
  category,
  size = 36,
}: {
  category: string;
  size?: number;
}) {
  const config = CATEGORY_CONFIG[category] ?? CATEGORY_CONFIG.expense_other!;
  const { Icon, bg, fg } = config;
  return (
    <div
      className={`rounded-lg ${bg} ${fg} flex items-center justify-center shrink-0`}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.5)} />
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────

export function urgency(dueDate: string): {
  label: string;
  tone: "negative" | "warning" | "neutral";
  days: number;
  formatted: string;
} {
  const due = new Date(dueDate + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.ceil((due.getTime() - today.getTime()) / 86400000);
  const formatted = due.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  if (days < 0)
    return {
      label: `Overdue · ${Math.abs(days)}d`,
      tone: "negative",
      days,
      formatted,
    };
  if (days === 0)
    return { label: "Due today", tone: "warning", days, formatted };
  if (days <= 3)
    return { label: `Due in ${days}d`, tone: "warning", days, formatted };
  return { label: `Due ${formatted}`, tone: "neutral", days, formatted };
}

export function dayLabel(dateStr: string): string {
  const date = new Date(dateStr.split("T")[0] + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (date.getTime() === today.getTime()) return "TODAY";
  if (date.getTime() === yesterday.getTime()) return "YESTERDAY";
  return date
    .toLocaleDateString("en-US", {
      weekday: "long",
      month: "short",
      day: "numeric",
    })
    .toUpperCase();
}

export function formatMoney(centimos: number, currency: string): string {
  const symbol = CURRENCY_INFO[currency as Currency]?.symbol ?? currency;
  return `${symbol}${(Math.abs(centimos) / 100).toFixed(2)}`;
}

export function toDateKey(value: string | Date): string {
  const s = typeof value === "string" ? value : value.toISOString();
  return s.split("T")[0]!;
}

// ── Small reusable bits ────────────────────────────────────────────────────

export function AmountPill({
  amount,
  type,
  currency,
}: {
  amount: number;
  type: LedgerEntryType;
  currency: string;
}) {
  const isIncome = type === "income";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[13px] font-semibold tabular-nums border ${
        isIncome
          ? "bg-positive-muted text-positive border-positive-border"
          : "bg-negative-muted text-negative border-negative-border"
      }`}
    >
      {isIncome ? "+" : "−"}
      {formatMoney(amount, currency)}
    </span>
  );
}

export function SummaryCard({ dashboard }: { dashboard: WalletDashboardRow }) {
  const t = useTranslations("wallet");
  const isNeg = dashboard.netBalance < 0;
  const currency = CURRENCIES.PEN; // TODO: derive from entries when multi-currency is supported
  const symbol = CURRENCY_INFO[currency].symbol;

  return (
    <div className="bg-surface border border-border rounded-xl p-5">
      <div className="flex justify-between items-start mb-4">
        <div>
          <p className="text-xs font-semibold text-fg-muted uppercase tracking-widest">
            {t("netThisMonth")}
          </p>
          <p
            className={`font-display text-5xl font-semibold leading-none mt-1 tabular-nums ${
              isNeg ? "text-negative" : "text-positive"
            }`}
          >
            <span className="text-lg text-fg-muted font-medium mr-1">
              {symbol}
            </span>
            {isNeg ? "−" : "+"}
            {(Math.abs(dashboard.netBalance) / 100).toFixed(2)}
          </p>
        </div>
        <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-semibold bg-yellow-50 text-yellow-800 border border-yellow-200">
          {currency}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-bg border border-border-subtle rounded-lg px-4 py-3">
          <p className="text-[11px] text-fg-muted uppercase tracking-widest font-semibold mb-1">
            {t("in")}
          </p>
          <p className="font-display text-xl font-semibold text-positive tabular-nums">
            +{formatMoney(dashboard.totalIn, currency)}
          </p>
        </div>
        <div className="bg-bg border border-border-subtle rounded-lg px-4 py-3">
          <p className="text-[11px] text-fg-muted uppercase tracking-widest font-semibold mb-1">
            {t("out")}
          </p>
          <p className="font-display text-xl font-semibold text-negative tabular-nums">
            −{formatMoney(dashboard.totalOut, currency)}
          </p>
        </div>
      </div>
    </div>
  );
}

// ── Pending bills ──────────────────────────────────────────────────────────

export function PendingBillRow({
  bill,
  onSkip,
  onMarkPaid,
  onEditAmount,
  onUnskip,
}: {
  bill: PendingBillCardRow;
  onSkip: () => void;
  onMarkPaid: () => void;
  onEditAmount: () => void;
  onUnskip: () => void;
}) {
  const t = useTranslations("wallet");
  const isSkipped = bill.status === "skipped";
  const u = urgency(toDateKey(bill.dueDate));
  const urgencyLabel =
    u.days < 0
      ? t("overdue", { days: String(Math.abs(u.days)) })
      : u.days === 0
        ? t("dueToday")
        : u.days <= 3
          ? t("dueInDays", { days: String(u.days) })
          : t("dueSoon", { formatted: u.formatted });
  const badgeClass =
    u.tone === "negative"
      ? "bg-negative-muted text-negative border-negative-border"
      : u.tone === "warning"
        ? "bg-warning-muted text-warning border-warning-border"
        : "bg-surface text-fg-secondary border-border";

  return (
    <div
      className={`border rounded-xl p-4 space-y-3 ${
        isSkipped
          ? "border-border bg-surface-hover opacity-70"
          : u.tone === "negative"
            ? "bg-surface border-negative-border bg-red-50/40"
            : u.tone === "warning"
              ? "bg-surface border-warning-border"
              : "bg-surface border-border"
      }`}
    >
      <div className="flex items-center gap-3">
        <CategoryIcon category={bill.category} size={40} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-fg truncate">{bill.name}</p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            {isSkipped ? (
              <span className="inline-flex items-center h-5 px-2 rounded-sm text-[11px] font-semibold border bg-surface text-fg-muted border-border">
                {t("skipped")}
              </span>
            ) : (
              <span
                className={`inline-flex items-center h-5 px-2 rounded-sm text-[11px] font-semibold border ${badgeClass}`}
              >
                {urgencyLabel}
              </span>
            )}
            <span className="text-xs text-fg-muted">
              {bill.category.replace(/_/g, " ")}
            </span>
          </div>
        </div>
        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold tabular-nums border ${
            isSkipped
              ? "bg-surface text-fg-muted border-border line-through"
              : u.tone === "negative"
                ? "bg-negative-muted text-negative border-negative-border"
                : "bg-warning-muted text-warning border-warning-border"
          }`}
        >
          {formatMoney(bill.amount, bill.currency)}
        </span>
      </div>
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-subtle">
        {isSkipped ? (
          <Button variant="outline" size="sm" onClick={onUnskip}>
            {t("undoSkip")}
          </Button>
        ) : (
          <>
            <Button variant="ghost" size="sm" onClick={onSkip}>
              {t("skipMonth")}
            </Button>
            <Button variant="outline" size="sm" onClick={onEditAmount}>
              {t("editAmountAction")}
            </Button>
            <Button size="sm" onClick={onMarkPaid}>
              <Check size={14} /> {t("markPaidAction")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

// ── Entry list ─────────────────────────────────────────────────────────────

export function EntryRow({
  entry,
  onSync,
  onDismissSync,
  onUndo,
  onEdit,
  onDelete,
}: {
  entry: LedgerEntryRow;
  onSync: () => void;
  onDismissSync: () => void;
  onUndo?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const t = useTranslations("wallet");
  const tCommon = useTranslations("common");
  const isOOS = entry.syncStatus === "out_of_sync";
  return (
    <>
      <div className="flex items-center gap-3 py-3 px-1 border-b border-border-subtle last:border-0">
        <CategoryIcon category={entry.category} size={36} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-fg truncate">
              {entry.description}
            </p>
            {entry.source === "group_expense" && (
              <span className="inline-flex items-center h-5 px-2 rounded-sm text-[11px] font-semibold bg-accent-muted text-accent border border-accent-border">
                {t("splits")}
              </span>
            )}
            {entry.source === "recurring_bill" && (
              <span className="hidden sm:inline-flex items-center gap-1 h-5 px-2 rounded-sm text-[11px] font-semibold bg-positive-muted text-positive border border-positive-border">
                <Check size={10} /> {t("paid")}
              </span>
            )}
            {entry.source === "recurring_bill" && onUndo && (
              <button
                onClick={onUndo}
                className="hidden sm:inline-flex items-center h-5 px-2 rounded-sm text-[11px] font-semibold bg-accent text-bg cursor-pointer"
              >
                {t("undo")}
              </button>
            )}
            {entry.source === "manual" && onEdit && (
              <button
                onClick={onEdit}
                className="hidden sm:inline-flex items-center gap-1 h-5 px-2 rounded-sm text-[11px] font-semibold bg-surface-hover text-fg-secondary border border-border-subtle cursor-pointer"
              >
                <Pencil size={9} /> {tCommon("edit")}
              </button>
            )}
            {entry.source === "manual" && onDelete && (
              <button
                onClick={onDelete}
                className="hidden sm:inline-flex items-center gap-1 h-5 px-2 rounded-sm text-[11px] font-semibold bg-negative-muted text-negative border border-negative-border cursor-pointer"
              >
                <Trash2 size={9} /> {tCommon("delete")}
              </button>
            )}
          </div>
          <p className="text-xs text-fg-muted mt-0.5">
            {entry.category.replace(/_/g, " ")}
          </p>
          {entry.source === "recurring_bill" && (
            <div className="flex sm:hidden items-center gap-2 mt-1.5">
              <span className="inline-flex items-center gap-1 h-5 px-2 rounded-sm text-[11px] font-semibold bg-positive-muted text-positive border border-positive-border">
                <Check size={10} /> {t("paid")}
              </span>
              {onUndo && (
                <button
                  onClick={onUndo}
                  className="inline-flex items-center h-5 px-2 rounded-sm text-[11px] font-semibold bg-accent text-bg cursor-pointer"
                >
                  {t("undo")}
                </button>
              )}
            </div>
          )}
          {entry.source === "manual" && (onEdit || onDelete) && (
            <div className="flex sm:hidden items-center gap-1.5 mt-1.5">
              {onEdit && (
                <button
                  onClick={onEdit}
                  className="inline-flex items-center gap-1 h-5 px-2 rounded-sm text-[11px] font-semibold bg-surface-hover text-fg-secondary border border-border-subtle cursor-pointer"
                >
                  <Pencil size={9} /> {tCommon("edit")}
                </button>
              )}
              {onDelete && (
                <button
                  onClick={onDelete}
                  className="inline-flex items-center gap-1 h-5 px-2 rounded-sm text-[11px] font-semibold bg-negative-muted text-negative border border-negative-border cursor-pointer"
                >
                  <Trash2 size={9} /> {tCommon("delete")}
                </button>
              )}
            </div>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <AmountPill
            amount={entry.amount}
            type={entry.type}
            currency={entry.currency}
          />
          <span className="text-[11px] text-fg-muted">{entry.currency}</span>
        </div>
      </div>
      {isOOS && (
        <div className="flex items-center gap-2 mx-1 mb-2 px-3 py-2 bg-warning-muted border border-warning-border rounded-lg text-xs text-warning">
          <RefreshCw size={13} className="shrink-0" />
          <span className="flex-1 text-fg-secondary">
            Split updated upstream — your entry is out of sync.
          </span>
          <button
            onClick={onDismissSync}
            className="font-semibold hover:underline"
          >
            Dismiss
          </button>
          <button
            onClick={onSync}
            className="font-semibold bg-warning text-white px-2 py-0.5 rounded-md"
          >
            Sync
          </button>
        </div>
      )}
    </>
  );
}

// ── Add entry dialog ───────────────────────────────────────────────────────

type TranslateFn = (key: string, params?: Record<string, string>) => string;

function getIncomeCategories(t: TranslateFn) {
  return [
    { value: "salary", label: t("categories.salary") },
    { value: "freelance", label: t("categories.freelance") },
    { value: "income_other", label: t("categories.incomeOther") },
  ];
}

function getExpenseCategories(t: TranslateFn) {
  return [
    { value: "food", label: t("categories.food") },
    { value: "transport", label: t("categories.transport") },
    { value: "entertainment", label: t("categories.entertainment") },
    { value: "health", label: t("categories.health") },
    { value: "housing", label: t("categories.housing") },
    { value: "utilities", label: t("categories.utilities") },
    { value: "services", label: t("categories.services") },
    { value: "expense_other", label: t("categories.expenseOther") },
  ];
}

type AddEntryPayload = {
  type: LedgerEntryType;
  amount: number;
  currency: string;
  category: string;
  description: string;
  date: Date;
  note?: string;
};

export function AddEntryDialog({
  open,
  onClose,
  onSubmit,
  isPending,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: AddEntryPayload) => void;
  isPending: boolean;
}) {
  const t = useTranslations("wallet");
  const tCommon = useTranslations("common");
  const [type, setType] = useState<LedgerEntryType>(LEDGER_ENTRY_TYPE.EXPENSE);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<string>(CURRENCIES.PEN);
  const [category, setCategory] = useState("expense_other");
  const [date, setDate] = useState(
    () => new Date().toISOString().split("T")[0]!,
  );
  const [note, setNote] = useState("");

  useEffect(() => {
    if (open) {
      setType(LEDGER_ENTRY_TYPE.EXPENSE);
      setDescription("");
      setAmount("");
      setCurrency(CURRENCIES.PEN);
      setCategory("expense_other");
      setDate(new Date().toISOString().split("T")[0]!);
      setNote("");
    }
  }, [open]);

  const visibleCats =
    type === "income" ? getIncomeCategories(t) : getExpenseCategories(t);

  function handleTypeChange(next: LedgerEntryType) {
    setType(next);
    setCategory(
      next === LEDGER_ENTRY_TYPE.INCOME ? "income_other" : "expense_other",
    );
  }

  const currencySymbol =
    CURRENCY_INFO[currency as Currency]?.symbol ?? currency;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSubmit({
      type,
      amount: Math.round(parseFloat(amount) * 100),
      currency,
      category,
      description,
      date: new Date(date),
      note: note || undefined,
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="font-display text-lg font-bold text-fg">
            {type === LEDGER_ENTRY_TYPE.INCOME
              ? t("form.addIncomeTitle")
              : t("form.addExpenseTitle")}
          </p>

          {/* Type toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-surface-hover border border-border-subtle rounded-lg">
            {(
              [LEDGER_ENTRY_TYPE.EXPENSE, LEDGER_ENTRY_TYPE.INCOME] as const
            ).map((entryType) => (
              <button
                key={entryType}
                type="button"
                onClick={() => handleTypeChange(entryType)}
                className={`h-9 rounded-md text-sm font-semibold transition-colors ${
                  type === entryType
                    ? `bg-surface shadow-sm ${entryType === LEDGER_ENTRY_TYPE.EXPENSE ? "text-negative" : "text-positive"}`
                    : "text-fg-secondary"
                }`}
              >
                {entryType === LEDGER_ENTRY_TYPE.EXPENSE
                  ? t("addExpenseAction")
                  : t("addIncomeAction")}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ae-desc">{t("form.description")}</Label>
            <Input
              id="ae-desc"
              placeholder={
                type === LEDGER_ENTRY_TYPE.INCOME
                  ? t("form.salaryPlaceholder")
                  : t("form.lunchPlaceholder")
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ae-amount">{t("form.amount")}</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-fg-muted font-display pointer-events-none">
                  {currencySymbol}
                </span>
                <Input
                  id="ae-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  className="pl-8"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ae-currency">{t("form.currency")}</Label>
              <select
                id="ae-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              >
                {(
                  Object.entries(CURRENCY_INFO) as [
                    string,
                    { symbol: string },
                  ][]
                ).map(([code, info]) => (
                  <option key={code} value={code}>
                    {info.symbol} {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ae-category">{t("form.category")}</Label>
            <select
              id="ae-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
            >
              {visibleCats.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ae-date">{t("form.date")}</Label>
            <Input
              id="ae-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ae-note">{t("form.note")}</Label>
            <textarea
              id="ae-note"
              placeholder={t("form.notePlaceholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[72px] rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent resize-y"
            />
          </div>

          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onClose}
            >
              {tCommon("cancel")}
            </Button>
            <Button type="submit" className="flex-1" disabled={isPending}>
              {isPending
                ? tCommon("loadingEllipsis")
                : type === LEDGER_ENTRY_TYPE.INCOME
                  ? t("form.addIncomeTitle")
                  : t("form.addExpenseTitle")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Edit entry dialog ──────────────────────────────────────────

type EditEntryPayload = {
  id: string;
  type?: LedgerEntryType;
  amount?: number;
  currency?: Currency;
  category?: string;
  description?: string;
  date?: Date;
  note?: string | null;
};

export function EditEntryDialog({
  entry,
  onClose,
  onSubmit,
  isPending,
}: {
  entry: LedgerEntryRow | null;
  onClose: () => void;
  onSubmit: (data: EditEntryPayload) => void;
  isPending: boolean;
}) {
  const t = useTranslations("wallet");
  const tCommon = useTranslations("common");
  const [type, setType] = useState<LedgerEntryType>(LEDGER_ENTRY_TYPE.EXPENSE);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<string>(CURRENCIES.PEN);
  const [category, setCategory] = useState("expense_other");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (entry) {
      setType(entry.type);
      setDescription(entry.description);
      setAmount((entry.amount / 100).toFixed(2));
      setCurrency(entry.currency);
      setCategory(entry.category);
      setDate(new Date(entry.date).toISOString().split("T")[0]!);
      setNote(entry.note ?? "");
    }
  }, [entry]);

  const visibleCats =
    type === LEDGER_ENTRY_TYPE.INCOME
      ? getIncomeCategories(t)
      : getExpenseCategories(t);
  const currencySymbol =
    CURRENCY_INFO[currency as Currency]?.symbol ?? currency;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!entry) return;
    onSubmit({
      id: entry.id,
      type,
      amount: Math.round(parseFloat(amount) * 100),
      currency: currency as Currency,
      category,
      description,
      date: new Date(date),
      note: note || null,
    });
  }

  return (
    <Dialog open={!!entry} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="font-display text-lg font-bold text-fg">
            {t("form.editEntryTitle")}
          </p>

          <div className="grid grid-cols-2 gap-2 p-1 bg-surface-hover border border-border-subtle rounded-lg">
            {(
              [LEDGER_ENTRY_TYPE.EXPENSE, LEDGER_ENTRY_TYPE.INCOME] as const
            ).map((entryType) => (
              <button
                key={entryType}
                type="button"
                onClick={() => setType(entryType)}
                className={`h-9 rounded-md text-sm font-semibold transition-colors ${
                  type === entryType
                    ? `bg-surface shadow-sm ${entryType === LEDGER_ENTRY_TYPE.EXPENSE ? "text-negative" : "text-positive"}`
                    : "text-fg-secondary"
                }`}
              >
                {entryType === LEDGER_ENTRY_TYPE.EXPENSE
                  ? t("addExpenseAction")
                  : t("addIncomeAction")}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ee-desc">{t("form.description")}</Label>
            <Input
              id="ee-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ee-amount">{t("form.amount")}</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-fg-muted font-display pointer-events-none">
                  {currencySymbol}
                </span>
                <Input
                  id="ee-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="pl-8"
                  required
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ee-currency">{t("form.currency")}</Label>
              <Input
                id="ee-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                maxLength={3}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t("form.category")}</Label>
            <div className="flex flex-wrap gap-2">
              {visibleCats.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => setCategory(c.value)}
                  className={`h-7 px-3 rounded-full text-xs font-semibold border transition-colors ${
                    category === c.value
                      ? "bg-accent text-bg border-accent"
                      : "bg-surface-hover text-fg-secondary border-border-subtle"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ee-date">{t("form.date")}</Label>
            <Input
              id="ee-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ee-note">{t("form.note")}</Label>
            <textarea
              id="ee-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[72px] rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent resize-y"
            />
          </div>

          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onClose}
            >
              {tCommon("cancel")}
            </Button>
            <Button type="submit" className="flex-1" disabled={isPending}>
              {isPending ? tCommon("saving") : tCommon("save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Edit occurrence amount dialog ─────────────────────────────

export function EditOccurrenceAmountDialog({
  bill,
  onClose,
  month,
}: {
  bill: PendingBillCardRow | null;
  onClose: () => void;
  month?: string;
}) {
  const t = useTranslations("wallet");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (bill) {
      setAmount((bill.amount / 100).toFixed(2));
      setNote(bill.note ?? "");
    }
  }, [bill]);

  const updateOverride = useMutation({
    ...orpc.wallet.updateBillEntryOverride.mutationOptions(),
    onSuccess: () => {
      if (month) {
        queryClient.invalidateQueries(
          orpc.wallet.getDashboard.queryOptions({ input: { month } }),
        );
      }
      toast.success(t("amountUpdated"));
      onClose();
    },
    onError: (error) => {
      captureException(error, { source: "wallet:updateBillEntryOverride" });
      toast.error(t("amountUpdateFailed"));
    },
  });

  if (!bill) return null;

  const currencySymbol =
    CURRENCY_INFO[bill.currency as Currency]?.symbol ?? bill.currency;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!bill) return;
    updateOverride.mutate({
      id: bill.billEntryId,
      amountOverride: Math.round(parseFloat(amount) * 100),
      note: note || null,
    });
  }

  return (
    <Dialog open={!!bill} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <CategoryIcon category={bill.category} size={44} />
            <div>
              <p className="text-[11px] font-semibold text-fg-muted uppercase tracking-widest">
                {t("editAmountSheet.title")}
              </p>
              <p className="font-display text-lg font-bold text-fg">
                {bill.name}
              </p>
            </div>
          </div>

          <div className="flex items-baseline justify-between rounded-lg bg-surface-hover border border-border-subtle px-4 py-3">
            <span className="text-sm text-fg-secondary">
              {t("editAmountSheet.baseAmount")}
            </span>
            <span className="text-sm font-medium text-fg-secondary">
              {currencySymbol} {(bill.baseAmount / 100).toFixed(2)}{" "}
              {bill.currency}
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="eoa-amount">{t("editAmountSheet.thisMonth")}</Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-fg-muted font-display pointer-events-none">
                {currencySymbol}
              </span>
              <Input
                id="eoa-amount"
                type="number"
                step="0.01"
                min="0.01"
                className="pl-8"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="eoa-note">{t("editAmountSheet.note")}</Label>
            <textarea
              id="eoa-note"
              placeholder={t("editAmountSheet.notePlaceholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[72px] rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent resize-y"
            />
          </div>

          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onClose}
            >
              {tCommon("cancel")}
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={updateOverride.isPending}
            >
              {updateOverride.isPending
                ? tCommon("saving")
                : t("editAmountSheet.save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Mark as paid drawer ────────────────────────────────────────────────────

type MarkAsPaidPayload = { id: string; amount?: number; note?: string };

export function MarkAsPaidDrawer({
  entry,
  onClose,
  onSubmit,
  isPending,
}: {
  entry: PendingBillCardRow | null;
  onClose: () => void;
  onSubmit: (data: MarkAsPaidPayload) => void;
  isPending: boolean;
}) {
  const t = useTranslations("wallet");
  const tCommon = useTranslations("common");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (entry) {
      setAmount((entry.amount / 100).toFixed(2));
      setNote("");
    }
  }, [entry]);

  if (!entry) return null;

  const currencySymbol =
    CURRENCY_INFO[entry.currency as Currency]?.symbol ?? entry.currency;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!entry?.entryId) return;
    onSubmit({
      id: entry.entryId,
      amount: amount ? Math.round(parseFloat(amount) * 100) : undefined,
      note: note || undefined,
    });
  }

  return (
    <Dialog open={!!entry} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <CategoryIcon category={entry.category} size={44} />
            <div>
              <p className="text-[11px] font-semibold text-fg-muted uppercase tracking-widest">
                {t("markPaidSheet.title")}
              </p>
              <p className="font-display text-lg font-bold text-fg">
                {entry.name}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="map-amount">
              {t("markPaidSheet.confirmedAmount")}
            </Label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-fg-muted font-display pointer-events-none">
                {currencySymbol}
              </span>
              <Input
                id="map-amount"
                type="number"
                step="0.01"
                min="0.01"
                className="pl-8"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <p className="text-[11px] text-fg-muted">
              {t("markPaidSheet.chargedNote", {
                symbol: currencySymbol,
                amount: (entry.amount / 100).toFixed(2),
              })}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="map-note">{t("markPaidSheet.note")}</Label>
            <textarea
              id="map-note"
              placeholder={t("markPaidSheet.notePlaceholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[72px] rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent resize-y"
            />
          </div>

          <div className="flex gap-3">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={onClose}
            >
              {tCommon("cancel")}
            </Button>
            <Button type="submit" className="flex-1" disabled={isPending}>
              <Check size={15} />{" "}
              {isPending ? tCommon("saving") : t("markPaidSheet.button")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────

export function WalletPage() {
  const t = useTranslations("wallet");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const [month, setMonth] = useState(currentMonthStr);
  const [filter, setFilter] = useState<"all" | LedgerEntryType>("all");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [paidEntry, setPaidEntry] = useState<PendingBillCardRow | null>(null);
  const [editingBillEntry, setEditingBillEntry] =
    useState<PendingBillCardRow | null>(null);
  const [editingEntry, setEditingEntry] = useState<LedgerEntryRow | null>(null);
  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null);
  const PAGE = 8;

  const { data: response, isPending } = useQuery(
    orpc.wallet.getDashboard.queryOptions({ input: { month } }),
  );
  const dashboard = response?.data;

  const createEntry = useMutation({
    ...orpc.wallet.createEntry.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(
        orpc.wallet.getDashboard.queryOptions({ input: { month } }),
      );
      toast.success(t("entryAdded"));
      setAddOpen(false);
    },
    onError: (error) => {
      captureException(error, { source: "wallet:createEntry" });
      toast.error(t("entryAddFailed"));
    },
  });

  const confirmEntry = useMutation({
    ...orpc.wallet.confirmEntry.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(
        orpc.wallet.getDashboard.queryOptions({ input: { month } }),
      );
      toast.success(t("markedPaid"));
      setPaidEntry(null);
    },
    onError: (error) => {
      captureException(error, { source: "wallet:confirmEntry" });
      toast.error(t("markPaidFailed"));
    },
  });

  const syncEntry = useMutation({
    ...orpc.wallet.syncEntry.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(
        orpc.wallet.getDashboard.queryOptions({ input: { month } }),
      );
      toast.success(t("entrySynced"));
    },
    onError: (error) => {
      captureException(error, { source: "wallet:syncEntry" });
      toast.error(t("entrySyncFailed"));
    },
  });

  const skipEntry = useMutation({
    ...orpc.wallet.skipEntry.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(
        orpc.wallet.getDashboard.queryOptions({ input: { month } }),
      );
      toast.success(t("billSkipped"));
    },
    onError: (error) => {
      captureException(error, { source: "wallet:skipEntry" });
      toast.error(t("skipFailed"));
    },
  });

  const deleteEntry = useMutation({
    ...orpc.wallet.deleteEntry.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(
        orpc.wallet.getDashboard.queryOptions({ input: { month } }),
      );
      toast.success(t("entryDeleted"));
    },
    onError: (error) => {
      captureException(error, { source: "wallet:deleteEntry" });
      toast.error(t("entryDeleteFailed"));
    },
  });

  const updateEntry = useMutation({
    ...orpc.wallet.updateEntry.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(
        orpc.wallet.getDashboard.queryOptions({ input: { month } }),
      );
      toast.success(t("entryUpdated"));
      setEditingEntry(null);
    },
    onError: (error) => {
      captureException(error, { source: "wallet:updateEntry" });
      toast.error(t("entryUpdateFailed"));
    },
  });

  const unconfirmMutation = useMutation(
    orpc.wallet.unconfirmBillEntry.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries(
          orpc.wallet.getDashboard.queryOptions({ input: { month } }),
        );
        toast.success(t("paymentUndone"));
      },
      onError: (error) => {
        captureException(error, { source: "wallet:unconfirmBillEntry" });
        toast.error(t("undoFailed"));
      },
    }),
  );

  function shiftMonth(delta: number) {
    const [yStr, mStr] = month.split("-");
    const y = Number(yStr);
    const m = Number(mStr);
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    setPage(1);
  }

  const monthLabel = new Date(month + "-01T00:00:00").toLocaleDateString(
    "en-US",
    {
      month: "long",
      year: "numeric",
    },
  );

  const filteredEntries = useMemo(() => {
    if (!dashboard) return [] as LedgerEntryRow[];
    const entries = dashboard.recentEntries.filter((e) => {
      if (filter === LEDGER_ENTRY_TYPE.INCOME)
        return e.type === LEDGER_ENTRY_TYPE.INCOME;
      if (filter === LEDGER_ENTRY_TYPE.EXPENSE)
        return e.type === LEDGER_ENTRY_TYPE.EXPENSE;
      return true;
    });
    return [...entries].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [dashboard, filter]);

  const visibleEntries = filteredEntries.slice(0, page * PAGE);
  const hasMore = visibleEntries.length < filteredEntries.length;

  const dayGroups = useMemo(() => {
    const groups = new Map<string, LedgerEntryRow[]>();
    for (const e of visibleEntries) {
      const key = toDateKey(e.date);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(e);
    }
    return [...groups.entries()];
  }, [visibleEntries]);

  if (isPending) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-3">
        <div className="h-8 w-40 bg-surface rounded animate-pulse" />
        <div className="h-40 bg-surface rounded-xl animate-pulse" />
        <div className="h-32 bg-surface rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!dashboard) {
    return (
      <div className="p-4 text-negative text-sm">Failed to load wallet.</div>
    );
  }

  const pendingBills = dashboard.pendingBills;

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 pb-16 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="text-xs font-semibold text-fg-muted uppercase tracking-widest">
            {t("title")}
          </p>
          <h1 className="font-display text-2xl font-bold text-fg leading-tight">
            {monthLabel}
          </h1>
        </div>
        <div className="flex items-center gap-1 bg-surface border border-border rounded-lg p-1">
          <button
            onClick={() => shiftMonth(-1)}
            className="w-7 h-7 flex items-center justify-center rounded-md text-fg-secondary hover:text-fg hover:bg-surface-hover transition-colors"
            aria-label={t("prevMonth")}
          >
            <ChevronLeft size={16} />
          </button>
          <span className="px-3 text-sm font-semibold text-fg min-w-28 text-center">
            {monthLabel}
          </span>
          <button
            onClick={() => shiftMonth(1)}
            className="w-7 h-7 flex items-center justify-center rounded-md text-fg-secondary hover:text-fg hover:bg-surface-hover transition-colors"
            aria-label={t("nextMonth")}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* Summary card */}
      <SummaryCard dashboard={dashboard} />

      {/* Pending bills */}
      {pendingBills.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <AlertCircle size={14} className="text-fg-muted" />
            <h2 className="text-sm font-semibold text-fg">
              {t("pendingBills")}
            </h2>
            <span className="text-xs font-semibold bg-surface-hover text-fg-secondary px-2 py-0.5 rounded-full border border-border-subtle">
              {pendingBills.length}
            </span>
          </div>
          {[...pendingBills]
            .sort((a, b) =>
              toDateKey(a.dueDate).localeCompare(toDateKey(b.dueDate)),
            )
            .map((bill) => (
              <PendingBillRow
                key={bill.billEntryId}
                bill={bill}
                onSkip={() =>
                  bill.entryId && skipEntry.mutate({ id: bill.entryId })
                }
                onMarkPaid={() => setPaidEntry(bill)}
                onEditAmount={() => setEditingBillEntry(bill)}
                onUnskip={() =>
                  bill.entryId && unconfirmMutation.mutate({ id: bill.entryId })
                }
              />
            ))}
        </div>
      )}

      {/* Entry list */}
      <div className="space-y-0">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-fg">{t("entries")}</h2>
            <span className="text-xs font-semibold bg-surface-hover text-fg-secondary px-2 py-0.5 rounded-full border border-border-subtle">
              {filteredEntries.length}
            </span>
          </div>
          <div className="flex items-center gap-0.5 p-0.5 bg-surface-hover border border-border-subtle rounded-lg">
            {(
              [
                "all",
                LEDGER_ENTRY_TYPE.INCOME,
                LEDGER_ENTRY_TYPE.EXPENSE,
              ] as const
            ).map((f) => (
              <button
                key={f}
                aria-selected={filter === f}
                onClick={() => {
                  setFilter(f);
                  setPage(1);
                }}
                className={`h-7 px-3 rounded-md text-xs font-semibold transition-colors ${
                  filter === f
                    ? "bg-surface text-fg shadow-sm"
                    : "text-fg-secondary hover:text-fg"
                }`}
              >
                {f === "all"
                  ? t("all")
                  : f === LEDGER_ENTRY_TYPE.INCOME
                    ? t("filterIn")
                    : t("filterOut")}
              </button>
            ))}
          </div>
        </div>

        {dayGroups.length === 0 ? (
          <div className="text-center py-10 border border-dashed border-border rounded-xl">
            <p className="text-sm font-medium text-fg">{t("noEntries")}</p>
            <p className="text-xs text-fg-muted mt-1">{t("noEntriesDesc")}</p>
          </div>
        ) : (
          <div className="bg-surface border border-border rounded-xl divide-y divide-border-subtle overflow-hidden">
            {dayGroups.map(([day, entries]) => (
              <div key={day}>
                <div className="px-4 pt-3 pb-1 text-[11px] font-semibold text-fg-muted uppercase tracking-widest">
                  {dayLabel(day) === "TODAY"
                    ? t("today")
                    : dayLabel(day) === "YESTERDAY"
                      ? t("yesterday")
                      : dayLabel(day)}
                </div>
                <div className="px-3">
                  {entries.map((e) => (
                    <EntryRow
                      key={e.id}
                      entry={e}
                      onSync={() => syncEntry.mutate({ id: e.id })}
                      onUndo={
                        e.source === "recurring_bill"
                          ? () => unconfirmMutation.mutate({ id: e.id })
                          : undefined
                      }
                      onEdit={
                        e.source === "manual"
                          ? () => setEditingEntry(e)
                          : undefined
                      }
                      onDelete={
                        e.source === "manual"
                          ? () => setDeletingEntryId(e.id)
                          : undefined
                      }
                      onDismissSync={() => {
                        queryClient.setQueryData(
                          orpc.wallet.getDashboard.queryOptions({
                            input: { month },
                          }).queryKey,
                          (old) => {
                            if (!old?.data) return old;
                            return {
                              ...old,
                              data: {
                                ...old.data,
                                recentEntries: old.data.recentEntries.map(
                                  (entry) =>
                                    entry.id === e.id
                                      ? { ...entry, syncStatus: "synced" }
                                      : entry,
                                ),
                              },
                            };
                          },
                        );
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {hasMore && (
          <div className="text-center pt-4">
            <Button variant="outline" onClick={() => setPage((p) => p + 1)}>
              {t("loadMore", {
                count: filteredEntries.length - visibleEntries.length,
              })}
            </Button>
          </div>
        )}
      </div>

      {/* FAB */}
      <button
        onClick={() => setAddOpen(true)}
        aria-label={t("addEntry")}
        className="fixed right-5 bottom-20 w-14 h-14 rounded-full bg-accent text-white flex items-center justify-center shadow-lg hover:bg-accent-hover transition-colors z-20"
      >
        <Plus size={22} />
      </button>

      {/* Dialogs */}
      <AddEntryDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSubmit={(data) => createEntry.mutate(data)}
        isPending={createEntry.isPending}
      />

      <MarkAsPaidDrawer
        entry={paidEntry}
        onClose={() => setPaidEntry(null)}
        onSubmit={(data) => confirmEntry.mutate(data)}
        isPending={confirmEntry.isPending}
      />

      <EditEntryDialog
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
        onSubmit={(data) => updateEntry.mutate(data)}
        isPending={updateEntry.isPending}
      />

      <EditOccurrenceAmountDialog
        bill={editingBillEntry}
        onClose={() => setEditingBillEntry(null)}
        month={month}
      />

      <ConfirmDialog
        open={!!deletingEntryId}
        onClose={() => setDeletingEntryId(null)}
        onConfirm={() => {
          if (deletingEntryId) deleteEntry.mutate({ id: deletingEntryId });
          setDeletingEntryId(null);
        }}
        isLoading={deleteEntry.isPending}
        title={t("deleteEntryTitle")}
        description={t("deleteEntryDesc")}
        confirmLabel={tCommon("delete")}
      />

      <WalletTabBar />
    </div>
  );
}
