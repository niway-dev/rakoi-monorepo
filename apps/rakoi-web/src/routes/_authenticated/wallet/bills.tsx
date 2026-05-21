import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useEffect, useRef } from "react";
import { orpc } from "@/lib/api-client";
import { Button, Dialog, DialogContent, Input, Label } from "@rakoi/web-ui";
import { toast } from "sonner";
import { captureException } from "@/lib/analytics";
import { WalletTabBar } from "@/components/wallet-tab-bar";
import { CURRENCY_INFO } from "@rakoi/domain/constants";
import type { RecurringBillRow } from "@rakoi/api-contract";
import { useTranslations } from "@rakoi/i18n";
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
  Plus,
  Search,
  Trash2,
  Pencil,
  Calendar,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/wallet/bills")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(orpc.wallet.listBills.queryOptions({ input: {} })),
  component: BillsPage,
});

// ── Helpers ───────────────────────────────────────────────────

const CATEGORY_CONFIG: Record<string, { Icon: React.ElementType; bg: string; fg: string }> = {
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

// Category key → wallet.categories.* subkey mapping
const CATEGORY_KEY_MAP: Record<string, string> = {
  salary: "salary",
  freelance: "freelance",
  income_other: "incomeOther",
  food: "food",
  transport: "transport",
  entertainment: "entertainment",
  health: "health",
  housing: "housing",
  utilities: "utilities",
  services: "services",
  group_expense: "groupExpense",
  expense_other: "expenseOther",
};

type WalletTranslateFn = (key: string, params?: Record<string, string>) => string;

function getCategoryLabel(category: string, tWallet: WalletTranslateFn): string {
  const subKey = CATEGORY_KEY_MAP[category];
  if (subKey) return tWallet(`categories.${subKey}`);
  return category.replace(/_/g, " ");
}

export function CategoryIcon({ category, size = 40 }: { category: string; size?: number }) {
  const config = CATEGORY_CONFIG[category] ?? CATEGORY_CONFIG.expense_other!;
  const { Icon, bg, fg } = config;
  return (
    <div
      className={`rounded-xl ${bg} ${fg} flex items-center justify-center shrink-0`}
      style={{ width: size, height: size }}
    >
      <Icon size={Math.round(size * 0.5)} />
    </div>
  );
}

function formatMoney(centimos: number, currency: string): string {
  const info = (CURRENCY_INFO as Record<string, { symbol: string }>)[currency];
  const symbol = info?.symbol ?? currency;
  return `${symbol}${(Math.abs(centimos) / 100).toFixed(2)}`;
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0] ?? "th");
}

// ── BillCard ──────────────────────────────────────────────────

export function BillCard({
  bill,
  onEdit,
  onToggle,
  onDelete,
  isDeleting = false,
}: {
  bill: RecurringBillRow;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
  isDeleting?: boolean;
}) {
  const t = useTranslations("bills");
  const tWallet = useTranslations("wallet");
  const tCommon = useTranslations("common");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const prevIsDeleting = useRef(false);
  useEffect(() => {
    if (prevIsDeleting.current && !isDeleting) {
      setShowDeleteConfirm(false);
    }
    prevIsDeleting.current = isDeleting;
  }, [isDeleting]);

  return (
    <>
      <div
        data-testid="bill-card"
        className={`bg-surface border border-border rounded-xl p-4 flex flex-col gap-3 ${!bill.active ? "opacity-60" : ""}`}
      >
        <div className="flex items-start gap-3">
          <CategoryIcon category={bill.category} size={44} />
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-semibold text-fg truncate">{bill.name}</p>
              <span
                role="switch"
                data-testid="bill-toggle"
                aria-checked={bill.active}
                tabIndex={0}
                onClick={onToggle}
                onKeyDown={(e) => {
                  if (e.key === " " || e.key === "Enter") onToggle();
                }}
                className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer shrink-0 ${bill.active ? "bg-accent" : "bg-border"}`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${bill.active ? "translate-x-4" : ""}`}
                />
              </span>
            </div>
            <p className="text-xs text-fg-muted mt-0.5">
              {getCategoryLabel(bill.category, tWallet)}
            </p>
          </div>
        </div>

        <div>
          <p className="font-display text-[22px] font-semibold text-fg tabular-nums leading-none">
            {formatMoney(bill.amount, bill.currency)}
            <span className="text-xs font-medium text-fg-muted ml-1.5">{t("perMonth")}</span>
          </p>
          <p className="text-xs text-fg-secondary mt-1 flex items-center gap-1">
            <Calendar size={11} />
            {tWallet("dueOrdinalEveryMonth", { ordinal: ordinal(bill.dueDayOfMonth) })}
          </p>
        </div>

        <div className="flex gap-2 pt-2 border-t border-border-subtle">
          <Button
            variant="ghost"
            size="sm"
            className="text-negative hover:bg-negative-muted px-2.5"
            aria-label={`Delete ${bill.name}`}
            data-testid="bill-delete"
            onClick={() => setShowDeleteConfirm(true)}
          >
            <Trash2 size={13} />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="flex-1"
            data-testid="bill-edit"
            onClick={onEdit}
          >
            <Pencil size={13} /> {tCommon("edit")}
          </Button>
          <Button variant="ghost" size="sm" className="flex-1" onClick={onToggle}>
            {bill.active ? tWallet("pause") : tWallet("activate")}
          </Button>
        </div>
      </div>

      <DeleteBillConfirmModal
        billName={bill.name}
        open={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={() => {
          onDelete();
        }}
        isDeleting={isDeleting}
      />
    </>
  );
}

// ── DeleteBillConfirmModal ────────────────────────────────────

export function DeleteBillConfirmModal({
  billName,
  open,
  onClose,
  onConfirm,
  isDeleting,
}: {
  billName: string;
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isDeleting: boolean;
}) {
  const t = useTranslations("bills");
  const tCommon = useTranslations("common");

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <div className="p-5 space-y-4">
          <p className="font-display text-lg font-bold text-fg">
            {t("delete.title", { name: billName })}
          </p>
          <ul className="space-y-2 text-sm text-fg-secondary">
            <li className="flex items-start gap-2">
              <span className="mt-0.5 text-fg-muted">•</span>
              {t("delete.line1")}
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 text-fg-muted">•</span>
              {t("delete.line2")}
            </li>
          </ul>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
              {tCommon("cancel")}
            </Button>
            <Button
              type="button"
              variant="default"
              className="flex-1 bg-negative hover:bg-negative/90 text-white"
              data-testid="bill-delete-confirm"
              onClick={onConfirm}
              disabled={isDeleting}
            >
              {isDeleting ? tCommon("deleting") : tCommon("delete")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── BillDialog ────────────────────────────────────────────────

// Expense categories for bills — labels resolved via wallet.categories.* i18n keys inside BillDialog.

export function BillDialog({
  open,
  bill,
  onClose,
  onSubmit,
  isSubmitting,
}: {
  open: boolean;
  bill: RecurringBillRow | null;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    amount: number;
    currency: string;
    category: string;
    dueDayOfMonth: number;
    active: boolean;
  }) => void;
  isSubmitting: boolean;
}) {
  const t = useTranslations("bills");
  const tCommon = useTranslations("common");
  const tWallet = useTranslations("wallet");
  const isEdit = !!bill;

  const expenseCategoriesBill = [
    { value: "food", label: tWallet("categories.food") },
    { value: "transport", label: tWallet("categories.transport") },
    { value: "entertainment", label: tWallet("categories.entertainment") },
    { value: "health", label: tWallet("categories.health") },
    { value: "housing", label: tWallet("categories.housing") },
    { value: "utilities", label: tWallet("categories.utilities") },
    { value: "services", label: tWallet("categories.services") },
    { value: "expense_other", label: tWallet("categories.expenseOther") },
  ];
  const [name, setName] = useState(bill?.name ?? "");
  const [amount, setAmount] = useState(bill ? (bill.amount / 100).toFixed(2) : "");
  const [currency, setCurrency] = useState(bill?.currency ?? "PEN");
  const [category, setCategory] = useState(bill?.category ?? "utilities");
  const [day, setDay] = useState(bill?.dueDayOfMonth ?? 1);
  const [active, setActive] = useState(bill?.active ?? true);

  useEffect(() => {
    if (!open) return;
    if (bill) {
      setName(bill.name);
      setAmount((bill.amount / 100).toFixed(2));
      setCurrency(bill.currency);
      setCategory(bill.category);
      setDay(bill.dueDayOfMonth);
      setActive(bill.active);
    } else {
      setName("");
      setAmount("");
      setCurrency("PEN");
      setCategory("utilities");
      setDay(1);
      setActive(true);
    }
  }, [open, bill]);

  const currencySymbol =
    (CURRENCY_INFO as Record<string, { symbol: string }>)[currency]?.symbol ?? currency;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cents = Math.round(parseFloat(amount || "0") * 100);
    if (!cents || !name.trim()) return;
    onSubmit({
      name: name.trim(),
      amount: cents,
      currency,
      category,
      dueDayOfMonth: day,
      active,
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="font-display text-lg font-bold text-fg">
            {isEdit ? t("form.editTitle") : t("form.newTitle")}
          </p>

          {isEdit && (
            <p className="text-xs text-fg-secondary bg-surface border border-border rounded-md px-3 py-2">
              {t("form.futureOnly")}
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="bd-name">{t("form.name")}</Label>
            <Input
              id="bd-name"
              data-testid="bill-name"
              placeholder={t("form.namePlaceholder")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bd-amount">{t("form.amount")}</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-fg-secondary font-display pointer-events-none">
                  {currencySymbol}
                </span>
                <Input
                  id="bd-amount"
                  data-testid="bill-amount"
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
              <Label htmlFor="bd-currency">{t("form.currency")}</Label>
              <select
                id="bd-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              >
                {(Object.entries(CURRENCY_INFO) as [string, { symbol: string }][]).map(
                  ([code, info]) => (
                    <option key={code} value={code}>
                      {info.symbol} {code}
                    </option>
                  ),
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bd-category">{t("form.category")}</Label>
              <select
                id="bd-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              >
                {expenseCategoriesBill.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bd-day">{t("form.dueDay")}</Label>
              <select
                id="bd-day"
                value={day}
                onChange={(e) => setDay(Number(e.target.value))}
                className="w-full rounded-md border border-border bg-bg px-3 py-2 text-sm text-fg focus:outline-none focus:ring-2 focus:ring-accent"
              >
                {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between px-3 py-2.5 bg-surface-hover border border-border-subtle rounded-lg">
            <div>
              <p className="text-sm font-semibold text-fg">{t("form.active")}</p>
              <p className="text-xs text-fg-muted">{t("form.activeDesc")}</p>
            </div>
            <span
              role="switch"
              aria-checked={active}
              tabIndex={0}
              onClick={() => setActive((v) => !v)}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") setActive((v) => !v);
              }}
              className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${active ? "bg-accent" : "bg-border"}`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${active ? "translate-x-4" : ""}`}
              />
            </span>
          </div>

          <div className="flex gap-2 px-3 py-2.5 bg-accent-muted border border-accent-border rounded-lg text-xs text-accent">
            <span className="shrink-0 mt-0.5">📅</span>
            <span>{t("form.scheduleNote", { ordinal: ordinal(day) })}</span>
          </div>

          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
              {tCommon("cancel")}
            </Button>
            <Button
              type="submit"
              className="flex-1"
              data-testid="bill-submit"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? tCommon("saving")
                : isEdit
                  ? t("form.saveButton")
                  : t("form.createButton")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Page ──────────────────────────────────────────────────────

export function BillsPage() {
  const t = useTranslations("bills");
  const queryClient = useQueryClient();
  const { data: response, isPending } = useQuery(orpc.wallet.listBills.queryOptions({ input: {} }));
  const bills = response?.data ?? [];

  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<RecurringBillRow | null>(null);
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    return bills.filter(
      (b) => (showInactive || b.active) && b.name.toLowerCase().includes(search.toLowerCase()),
    );
  }, [bills, search, showInactive]);

  const activeBills = filtered.filter((b) => b.active);
  const inactiveBills = filtered.filter((b) => !b.active);
  const allActiveBills = bills.filter((b) => b.active);
  const monthlyTotal = allActiveBills.reduce((s, b) => s + b.amount, 0);

  const toggleBill = useMutation({
    ...orpc.wallet.updateBill.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(orpc.wallet.listBills.queryOptions({ input: {} }));
      toast.success(t("updated"));
    },
    onError: (error) => {
      captureException(error, { source: "wallet:toggleBill" });
      toast.error(t("updateFailed"));
    },
  });

  const createBill = useMutation({
    ...orpc.wallet.createBill.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(orpc.wallet.listBills.queryOptions({ input: {} }));
      toast.success(t("created"));
      setCreating(false);
    },
    onError: (error) => {
      captureException(error, { source: "wallet:createBill" });
      toast.error(t("createFailed"));
    },
  });

  const editBill = useMutation({
    ...orpc.wallet.updateBill.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(orpc.wallet.listBills.queryOptions({ input: {} }));
      toast.success(t("updated"));
      setEditing(null);
    },
    onError: (error) => {
      captureException(error, { source: "wallet:editBill" });
      toast.error(t("updateFailed"));
    },
  });

  const deleteBill = useMutation({
    ...orpc.wallet.deleteBill.mutationOptions(),
    onSuccess: () => {
      queryClient.invalidateQueries(orpc.wallet.listBills.queryOptions({ input: {} }));
      toast.success(t("deleted"));
      setEditing(null);
    },
    onError: (error) => {
      captureException(error, { source: "wallet:deleteBill" });
      toast.error(t("deleteFailed"));
    },
  });

  if (isPending) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-32 bg-surface rounded-xl animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6 pb-16">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <p className="text-xs font-semibold text-fg-muted uppercase tracking-widest">
            {t("recurring")}
          </p>
          <h1 className="font-display text-2xl font-bold text-fg">{t("title")}</h1>
        </div>
        <Button onClick={() => setCreating(true)} data-testid="new-bill-button">
          <Plus size={16} /> {t("newBill")}
        </Button>
      </div>

      {/* Stats row */}
      <div className="bg-surface border border-border rounded-xl p-5 grid grid-cols-3 gap-4">
        <div>
          <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-widest">
            {t("activeBills")}
          </p>
          <p className="font-display text-2xl font-semibold text-fg mt-1">
            {allActiveBills.length}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-widest">
            {t("monthlyTotal")}
          </p>
          <p className="font-display text-2xl font-semibold text-yellow-700 mt-1 tabular-nums">
            {formatMoney(monthlyTotal, "PEN")}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-widest">
            {t("yearly")}
          </p>
          <p className="font-display text-2xl font-semibold text-fg-secondary mt-1 tabular-nums">
            {formatMoney(monthlyTotal * 12, "PEN")}
          </p>
        </div>
      </div>

      {/* Search + filter */}
      <div className="flex gap-3 flex-wrap">
        <div className="flex items-center gap-2 px-3 flex-1 min-w-48 h-8 rounded-md border border-border focus-within:border-accent focus-within:ring-1 focus-within:ring-accent/50 transition-colors">
          <Search size={14} className="text-fg-muted shrink-0 pointer-events-none" />
          <Input
            placeholder={t("searchPlaceholder")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="border-0 focus-visible:ring-0 p-0 h-full rounded-none"
          />
        </div>
        <label className="flex items-center gap-2.5 px-3 bg-surface border border-border rounded-lg h-10 text-sm text-fg-secondary cursor-pointer select-none">
          <span
            role="switch"
            data-testid="show-inactive-toggle"
            aria-checked={showInactive}
            tabIndex={0}
            onClick={() => setShowInactive((v) => !v)}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") setShowInactive((v) => !v);
            }}
            className={`relative w-9 h-5 rounded-full transition-colors cursor-pointer ${showInactive ? "bg-accent" : "bg-border"}`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${showInactive ? "translate-x-4" : ""}`}
            />
          </span>
          {t("showInactive")}
        </label>
      </div>

      {/* Bills grid */}
      {filtered.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-border rounded-xl">
          <p className="text-sm font-medium text-fg">{t("empty")}</p>
          <p className="text-xs text-fg-muted mt-1">{t("emptyDesc")}</p>
          <Button className="mt-4" onClick={() => setCreating(true)}>
            <Plus size={15} /> {t("newBill")}
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {activeBills.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeBills.map((b) => (
                <BillCard
                  key={b.id}
                  bill={b}
                  onEdit={() => setEditing(b)}
                  onToggle={() => toggleBill.mutate({ id: b.id, active: !b.active })}
                  onDelete={() => deleteBill.mutate({ id: b.id })}
                  isDeleting={deleteBill.isPending && deleteBill.variables?.id === b.id}
                />
              ))}
            </div>
          )}
          {inactiveBills.length > 0 && (
            <>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-fg">{t("inactive")}</h3>
                <span className="text-xs font-semibold bg-surface-hover text-fg-secondary px-2 py-0.5 rounded-full border border-border-subtle">
                  {inactiveBills.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {inactiveBills.map((b) => (
                  <BillCard
                    key={b.id}
                    bill={b}
                    onEdit={() => setEditing(b)}
                    onToggle={() => toggleBill.mutate({ id: b.id, active: !b.active })}
                    onDelete={() => deleteBill.mutate({ id: b.id })}
                    isDeleting={deleteBill.isPending && deleteBill.variables?.id === b.id}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* BillDialog */}
      <BillDialog
        open={creating || !!editing}
        bill={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSubmit={(data) => {
          if (editing) {
            editBill.mutate({ id: editing.id, ...data });
          } else {
            createBill.mutate(data);
          }
        }}
        isSubmitting={createBill.isPending || editBill.isPending}
      />

      <WalletTabBar />
    </div>
  );
}
