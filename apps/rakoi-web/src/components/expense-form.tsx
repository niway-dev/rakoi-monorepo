import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { useTranslations } from "@rakoi/i18n";
import { Button, Card, CardContent, Input, Label, Textarea, Checkbox } from "@rakoi/web-ui";
import {
  SPLIT_TYPES,
  splitEvenly,
  splitWithExtras,
  validateSplitAmounts,
  validateExtras,
} from "@rakoi/domain/constants";
import type { SplitType } from "@rakoi/domain/constants";

export type ExpenseFormData = {
  description: string;
  amount: number;
  splitType: SplitType;
  payers: { memberId: string; amount: number }[];
  splits: { memberId: string; amount: number; extraAmount?: number }[];
};

type InitialValues = {
  description: string;
  amount: number;
  splitType?: string;
  payers: { memberId: string; amount: number }[];
  splits: { memberId: string; amount: number; extraAmount?: number }[];
};

type ExpenseFormProps = {
  members: { memberId: string; displayName: string }[];
  currencySymbol: string;
  currentMemberId: string | undefined;
  isPending: boolean;
  /** The member list is being refetched: saving now could leave someone out of the split. */
  isRefreshingMembers?: boolean;
  submitLabel: string;
  initialValues?: InitialValues;
  onSubmit: (data: ExpenseFormData) => void;
  onAddMember?: () => void;
};

function detectSplitType(initialValues: InitialValues): SplitType {
  if (
    initialValues.splitType &&
    Object.values(SPLIT_TYPES).includes(initialValues.splitType as SplitType)
  ) {
    return initialValues.splitType as SplitType;
  }
  // Fallback: pattern-match for old expenses without splitType
  const { splits } = initialValues;
  if (splits.length === 0) return SPLIT_TYPES.EVEN;
  if (splits.some((s) => (s.extraAmount ?? 0) > 0)) return SPLIT_TYPES.EXTRAS;
  const allEqual = splits.every((s) => s.amount === splits[0]!.amount);
  if (allEqual) return SPLIT_TYPES.EVEN;
  return SPLIT_TYPES.AMOUNTS;
}

function formatAmountDisplay(raw: string): string {
  if (!raw) return "";
  const [intPart, decPart] = raw.split(".");
  const formatted = intPart!.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart !== undefined ? `${formatted}.${decPart}` : formatted;
}

function parseAmountInput(value: string): string | null {
  const stripped = value.replace(/,/g, "");
  // Allow empty, digits, single dot, up to 2 decimal places
  if (!/^\d*\.?\d{0,2}$/.test(stripped)) return null;
  // Max 9 digits (excluding dot)
  if (stripped.replace(".", "").length > 9) return null;
  return stripped;
}

function MemberInitial({ name, className }: { name: string; className?: string }) {
  return (
    <div
      className={`flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-sm font-bold text-accent ${className ?? ""}`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

export function ExpenseForm({
  members,
  currencySymbol,
  currentMemberId,
  isPending,
  isRefreshingMembers = false,
  submitLabel,
  initialValues,
  onSubmit,
  onAddMember,
}: ExpenseFormProps) {
  const t = useTranslations("expenses");
  const tCommon = useTranslations("common");
  const SPLIT_MODES: { key: SplitType; label: string; desc: string }[] = [
    { key: SPLIT_TYPES.EVEN, label: t("form.splitEvenly"), desc: t("form.splitEvenlyDesc") },
    { key: SPLIT_TYPES.AMOUNTS, label: t("form.byAmount"), desc: t("form.byAmountDesc") },
    { key: SPLIT_TYPES.EXTRAS, label: t("form.sharedExtras"), desc: t("form.sharedExtrasDesc") },
  ];
  // --- Amount & description ---
  const [amountStr, setAmountStr] = useState(() =>
    initialValues ? (initialValues.amount / 100).toFixed(2) : "",
  );
  const [description, setDescription] = useState(() => initialValues?.description ?? "");

  // --- Who paid ---
  const [selectedPayers, setSelectedPayers] = useState<Set<string>>(() => {
    if (initialValues) return new Set(initialValues.payers.map((p) => p.memberId));
    return currentMemberId ? new Set([currentMemberId]) : new Set();
  });
  const [payerAmounts, setPayerAmounts] = useState<Record<string, string>>(() => {
    if (initialValues && initialValues.payers.length > 1) {
      return Object.fromEntries(
        initialValues.payers.map((p) => [p.memberId, (p.amount / 100).toFixed(2)]),
      );
    }
    return {};
  });

  // --- Split mode ---
  const [splitMode, setSplitMode] = useState<SplitType>(() => {
    if (initialValues) return detectSplitType(initialValues);
    return SPLIT_TYPES.EVEN;
  });

  // --- Even mode state ---
  const [selectedSplitMembers, setSelectedSplitMembers] = useState<Set<string>>(() => {
    if (initialValues) {
      const detected = detectSplitType(initialValues);
      if (detected === SPLIT_TYPES.EVEN) {
        if (initialValues.splits.length > 0 && initialValues.splits.length < members.length) {
          return new Set(initialValues.splits.map((s) => s.memberId));
        }
        return new Set(members.map((m) => m.memberId));
      }
      return new Set(initialValues.splits.map((s) => s.memberId));
    }
    return new Set(members.map((m) => m.memberId));
  });

  // --- Amounts mode state ---
  const [customAmounts, setCustomAmounts] = useState<Record<string, string>>(() => {
    if (initialValues && detectSplitType(initialValues) === SPLIT_TYPES.AMOUNTS) {
      return Object.fromEntries(
        initialValues.splits.map((s) => [s.memberId, (s.amount / 100).toFixed(2)]),
      );
    }
    return {};
  });

  // --- Extras mode state ---
  const [extras, setExtras] = useState<Record<string, string>>(() => {
    if (initialValues && detectSplitType(initialValues) === SPLIT_TYPES.EXTRAS) {
      return Object.fromEntries(
        initialValues.splits
          .filter((s) => (s.extraAmount ?? 0) > 0)
          .map((s) => [s.memberId, ((s.extraAmount ?? 0) / 100).toFixed(2)]),
      );
    }
    return {};
  });

  // --- Sync new members into even split when members list grows ---
  const prevMemberCount = useRef(members.length);
  useEffect(() => {
    if (members.length > prevMemberCount.current && splitMode === SPLIT_TYPES.EVEN) {
      const currentIds = new Set(selectedSplitMembers);
      const newMembers = members.filter((m) => !currentIds.has(m.memberId));
      if (newMembers.length > 0) {
        setSelectedSplitMembers((prev) => {
          const next = new Set(prev);
          for (const m of newMembers) next.add(m.memberId);
          return next;
        });
      }
    }
    prevMemberCount.current = members.length;
  }, [members.length]);

  // --- Derived values ---
  const amountCentimos = Math.round(Number.parseFloat(amountStr || "0") * 100);
  const isMultiPayer = selectedPayers.size > 1;
  const allSelected = selectedSplitMembers.size === members.length;

  // Even mode calculations
  const evenMemberIds = Array.from(selectedSplitMembers);
  const evenSplits =
    amountCentimos > 0 && evenMemberIds.length > 0
      ? splitEvenly(amountCentimos, evenMemberIds)
      : [];

  // Amounts mode calculations
  const customTotal = members.reduce((sum, m) => {
    const val = customAmounts[m.memberId];
    return sum + (val ? Math.round(Number.parseFloat(val) * 100) : 0);
  }, 0);
  const customValid =
    amountCentimos > 0 && validateSplitAmounts(amountCentimos, [customTotal]).valid;

  // Extras mode calculations
  const totalExtrasCentimos = members.reduce((sum, m) => {
    const val = extras[m.memberId];
    return sum + (val ? Math.round(Number.parseFloat(val) * 100) : 0);
  }, 0);
  const extrasValid =
    amountCentimos > 0 && validateExtras(amountCentimos, totalExtrasCentimos).valid;
  const sharedPool = amountCentimos - totalExtrasCentimos;
  const extrasMap = new Map(
    members.map((m) => [
      m.memberId,
      Math.round(Number.parseFloat(extras[m.memberId] || "0") * 100),
    ]),
  );
  const extrasSplits =
    amountCentimos > 0 && extrasValid
      ? splitWithExtras(
          amountCentimos,
          members.map((m) => m.memberId),
          extrasMap,
        )
      : [];

  // --- Handlers ---
  const togglePayer = (memberId: string) => {
    const next = new Set(selectedPayers);
    if (next.has(memberId)) {
      if (next.size > 1) next.delete(memberId);
    } else {
      next.add(memberId);
    }
    setSelectedPayers(next);
  };

  const toggleSplitMember = (memberId: string) => {
    const next = new Set(selectedSplitMembers);
    if (next.has(memberId)) {
      if (next.size > 1) next.delete(memberId);
    } else {
      next.add(memberId);
    }
    setSelectedSplitMembers(next);
  };

  const toggleAllMembers = () => {
    if (allSelected) {
      // Keep at least one — keep current user or first member
      const keep = currentMemberId ?? members[0]?.memberId;
      setSelectedSplitMembers(keep ? new Set([keep]) : new Set());
    } else {
      setSelectedSplitMembers(new Set(members.map((m) => m.memberId)));
    }
  };

  const handleModeChange = (mode: SplitType) => {
    setSplitMode(mode);
    if (mode === SPLIT_TYPES.EVEN) {
      setSelectedSplitMembers(new Set(members.map((m) => m.memberId)));
    }
    if (mode === SPLIT_TYPES.AMOUNTS && Object.keys(customAmounts).length === 0) {
      // Pre-fill with equal split
      const count = members.length;
      if (count > 0 && amountCentimos > 0) {
        const perPerson = (amountCentimos / 100 / count).toFixed(2);
        setCustomAmounts(Object.fromEntries(members.map((m) => [m.memberId, perPerson])));
      }
    }
  };

  const getMemberLabel = (member: { memberId: string; displayName: string }) =>
    member.memberId === currentMemberId ? `You (${member.displayName})` : member.displayName;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || amountCentimos <= 0) return;

    // Build payers
    let payers: { memberId: string; amount: number }[];
    if (isMultiPayer) {
      payers = Array.from(selectedPayers).map((memberId) => ({
        memberId,
        amount: Math.round(Number.parseFloat(payerAmounts[memberId] || "0") * 100),
      }));
      const total = payers.reduce((s, p) => s + p.amount, 0);
      if (total !== amountCentimos) {
        toast.error(t("form.validationPayerTotal"));
        return;
      }
    } else {
      const payerId = Array.from(selectedPayers)[0]!;
      payers = [{ memberId: payerId, amount: amountCentimos }];
    }

    // Build splits based on mode
    let splits: { memberId: string; amount: number; extraAmount?: number }[];

    if (splitMode === SPLIT_TYPES.EVEN) {
      const selected = Array.from(selectedSplitMembers);
      if (selected.length === 0) {
        toast.error(t("form.validationOneMember"));
        return;
      }
      splits = splitEvenly(amountCentimos, selected);
    } else if (splitMode === SPLIT_TYPES.AMOUNTS) {
      splits = members
        .filter((m) => {
          const val = customAmounts[m.memberId];
          return val && Number.parseFloat(val) > 0;
        })
        .map((m) => ({
          memberId: m.memberId,
          amount: Math.round(Number.parseFloat(customAmounts[m.memberId] || "0") * 100),
        }));
      if (splits.length === 0) {
        toast.error(t("form.validationEnterAmounts"));
        return;
      }
      const splitTotal = splits.reduce((s, sp) => s + sp.amount, 0);
      if (Math.abs(splitTotal - amountCentimos) > 1) {
        toast.error(
          t("form.validationSplitTotal", {
            split: (splitTotal / 100).toFixed(2),
            total: (amountCentimos / 100).toFixed(2),
          }),
        );
        return;
      }
    } else {
      // Extras mode
      if (!extrasValid) {
        toast.error(t("form.validationExtrasExceed"));
        return;
      }
      const extrasMapSubmit = new Map<string, number>();
      for (const m of members) {
        const val = extras[m.memberId];
        if (val) extrasMapSubmit.set(m.memberId, Math.round(Number.parseFloat(val) * 100));
      }
      splits = splitWithExtras(
        amountCentimos,
        members.map((m) => m.memberId),
        extrasMapSubmit,
      );
    }

    onSubmit({
      description: description.trim(),
      amount: amountCentimos,
      splitType: splitMode,
      payers,
      splits,
    });
  };

  return (
    <form onSubmit={handleSubmit}>
      {/* Amount & Description */}
      <Card className="mb-4">
        <CardContent className="p-5 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="amount" className="text-xs text-fg-muted text-center block">
              {t("form.amount")}
            </Label>
            <div className="flex items-baseline justify-center gap-1">
              <span className="text-2xl text-fg-secondary font-display">{currencySymbol}</span>
              <Input
                id="amount"
                data-testid="expense-amount"
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={formatAmountDisplay(amountStr)}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const parsed = parseAmountInput(e.target.value);
                  if (parsed !== null) setAmountStr(parsed);
                }}
                className="text-5xl font-display font-extrabold border-none bg-transparent p-0 h-auto focus-visible:ring-0 tracking-tight text-center w-full"
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-xs text-fg-muted">
              {t("form.description")}
            </Label>
            <Textarea
              id="description"
              data-testid="expense-description"
              placeholder={t("form.descriptionPlaceholder")}
              value={description}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                setDescription(e.target.value)
              }
              maxLength={500}
              rows={3}
              className="resize-none min-h-[4.5rem]"
            />
          </div>
        </CardContent>
      </Card>

      {/* Who paid */}
      <Card className="mb-4">
        <CardContent className="p-5 space-y-3">
          <Label className="text-sm font-semibold">{t("form.whoPaid")}</Label>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {members.map((member) => {
              const isSelected = selectedPayers.has(member.memberId);
              const label = member.memberId === currentMemberId ? "You" : member.displayName;
              return (
                <button
                  key={member.memberId}
                  type="button"
                  onClick={() => togglePayer(member.memberId)}
                  className={`flex-1 min-w-[4.5rem] flex flex-col items-center gap-1.5 p-3 rounded-xl border transition-colors ${
                    isSelected
                      ? "bg-accent/5 border-accent/30"
                      : "bg-surface-raised border-border hover:border-border-hover"
                  }`}
                >
                  <div
                    className={`flex size-9 items-center justify-center rounded-lg text-sm font-bold ${
                      isSelected
                        ? "bg-accent/20 text-accent ring-2 ring-accent"
                        : "bg-muted text-fg-muted"
                    }`}
                  >
                    {member.displayName.charAt(0).toUpperCase()}
                  </div>
                  <span
                    className={`text-xs font-medium truncate max-w-full ${isSelected ? "text-fg" : "text-fg-secondary"}`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={onAddMember}
              disabled={!onAddMember}
              className="flex-shrink-0 w-16 flex flex-col items-center gap-1.5 p-3 rounded-xl border border-dashed border-border hover:border-accent/30 hover:bg-accent/5 transition-colors cursor-pointer disabled:cursor-default disabled:hover:border-border disabled:hover:bg-transparent"
            >
              <div className="flex size-9 items-center justify-center rounded-lg bg-surface-raised text-fg-muted text-sm">
                +
              </div>
              <span className="text-xs text-fg-muted">{tCommon("add")}</span>
            </button>
          </div>
          {/* Multi-payer amounts */}
          {isMultiPayer && (
            <div className="space-y-2 pt-2 border-t border-border">
              {Array.from(selectedPayers).map((memberId) => {
                const member = members.find((m) => m.memberId === memberId);
                if (!member) return null;
                return (
                  <div key={memberId} className="flex items-center gap-3">
                    <span className="flex-1 text-sm">{getMemberLabel(member)}</span>
                    <div className="flex items-center gap-1 w-28">
                      <span className="text-xs text-fg-secondary">{currencySymbol}</span>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        value={payerAmounts[memberId] || ""}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setPayerAmounts((prev) => ({ ...prev, [memberId]: e.target.value }))
                        }
                        className="h-8 text-sm"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Split between */}
      <Card className="mb-4">
        <CardContent className="p-5 space-y-3">
          <Label className="text-sm font-semibold">{t("form.splitBetween")}</Label>

          {/* Mode tabs */}
          <div className="flex gap-1.5">
            {SPLIT_MODES.map((mode) => (
              <Button
                key={mode.key}
                type="button"
                variant={splitMode === mode.key ? "default" : "outline"}
                size="sm"
                data-testid={`split-mode-${mode.key}`}
                onClick={() => handleModeChange(mode.key)}
                className="text-xs"
              >
                {mode.label}
              </Button>
            ))}
          </div>
          <p className="text-xs text-fg-muted">
            {SPLIT_MODES.find((m) => m.key === splitMode)?.desc}
          </p>

          {/* ─── SPLIT EVENLY ─── */}
          {splitMode === SPLIT_TYPES.EVEN && (
            <div className="space-y-1.5">
              {/* Select all toggle */}
              <button
                type="button"
                onClick={toggleAllMembers}
                className={`flex w-full items-center justify-between px-3 py-2.5 rounded-lg border transition-colors ${
                  allSelected ? "bg-accent/8 border-accent/20" : "bg-transparent border-border"
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Checkbox checked={allSelected} onCheckedChange={toggleAllMembers} />
                  <span
                    className={`text-sm font-medium ${allSelected ? "text-accent" : "text-fg-secondary"}`}
                  >
                    {t("form.splitEquallyAmong")}
                  </span>
                </div>
                <span className="text-xs text-fg-muted">
                  {t("form.members", { count: members.length })}
                </span>
              </button>

              {/* Member rows */}
              {members.map((member) => {
                const isSelected = selectedSplitMembers.has(member.memberId);
                const splitEntry = evenSplits.find((s) => s.memberId === member.memberId);
                return (
                  <button
                    key={member.memberId}
                    type="button"
                    onClick={() => toggleSplitMember(member.memberId)}
                    className={`flex w-full items-center justify-between px-3 py-2.5 rounded-lg border transition-colors ${
                      isSelected
                        ? "bg-accent/4 border-accent/10"
                        : "bg-transparent border-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Checkbox
                        checked={isSelected}
                        onCheckedChange={() => toggleSplitMember(member.memberId)}
                      />
                      <MemberInitial name={member.displayName} />
                      <span className={`text-sm ${isSelected ? "text-fg" : "text-fg-secondary"}`}>
                        {getMemberLabel(member)}
                      </span>
                    </div>
                    {isSelected && splitEntry ? (
                      <span className="text-sm font-bold text-accent font-display">
                        {currencySymbol}
                        {(splitEntry.amount / 100).toFixed(2)}
                      </span>
                    ) : isSelected ? (
                      <span className="text-sm text-fg-muted">—</span>
                    ) : (
                      <span className="text-xs text-fg-muted">{t("form.wontPay")}</span>
                    )}
                  </button>
                );
              })}

              {/* Summary when not all selected */}
              {selectedSplitMembers.size > 0 && selectedSplitMembers.size < members.length && (
                <div className="flex justify-between px-3 py-2 mt-1 rounded-lg bg-surface-raised">
                  <span className="text-xs text-fg-muted">
                    {selectedSplitMembers.size} of {members.length} &middot; {currencySymbol}
                    {(amountCentimos / 100 / selectedSplitMembers.size).toFixed(2)} each
                  </span>
                  <span className="text-sm font-bold text-gold-400 font-display">
                    {currencySymbol}
                    {(amountCentimos / 100).toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* ─── BY AMOUNT ─── */}
          {splitMode === SPLIT_TYPES.AMOUNTS && (
            <div className="space-y-1">
              {members.map((member, i) => (
                <div
                  key={member.memberId}
                  className={`flex items-center justify-between py-2.5 px-1 ${
                    i < members.length - 1 ? "border-b border-border/50" : ""
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <MemberInitial name={member.displayName} />
                    <span className="text-sm">{getMemberLabel(member)}</span>
                  </div>
                  <div className="flex items-center gap-1 w-28">
                    <span className="text-xs text-fg-secondary">{currencySymbol}</span>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0.00"
                      data-testid="split-amount"
                      value={customAmounts[member.memberId] ?? ""}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCustomAmounts((prev) => ({ ...prev, [member.memberId]: e.target.value }))
                      }
                      className="h-8 text-sm text-right"
                    />
                  </div>
                </div>
              ))}
              {/* Total check */}
              <div
                className={`flex justify-between px-3 py-2.5 mt-2 rounded-lg ${
                  customValid ? "bg-positive/8" : "bg-negative/8"
                }`}
              >
                <span className={`text-xs ${customValid ? "text-positive" : "text-negative"}`}>
                  {customValid
                    ? t("form.amountsMatch")
                    : t("form.offBy", {
                        amount: `${currencySymbol}${((customTotal - amountCentimos) / 100).toFixed(2)}`,
                      })}
                </span>
                <span
                  className={`text-sm font-bold font-display ${customValid ? "text-positive" : "text-negative"}`}
                >
                  {currencySymbol}
                  {(customTotal / 100).toFixed(2)}
                  {!customValid && ` / ${currencySymbol}${(amountCentimos / 100).toFixed(2)}`}
                </span>
              </div>
            </div>
          )}

          {/* ─── SHARED + EXTRAS ─── */}
          {splitMode === SPLIT_TYPES.EXTRAS && (
            <div className="space-y-3">
              {/* How it works */}
              <div className="px-3 py-2.5 rounded-lg bg-violet-500/8 border border-violet-500/15">
                <p className="text-xs font-semibold text-violet-400 mb-1">{t("form.howItWorks")}</p>
                <p className="text-xs text-fg-secondary leading-relaxed">
                  {t("form.sharedExtrasExplain")}
                </p>
              </div>

              {/* Breakdown */}
              <div className="px-3 py-2.5 rounded-lg bg-surface-raised border border-border/50 space-y-1">
                <div className="flex justify-between">
                  <span className="text-xs text-fg-muted">{t("form.total")}</span>
                  <span className="text-xs font-semibold font-display">
                    {currencySymbol}
                    {(amountCentimos / 100).toFixed(2)}
                  </span>
                </div>
                {totalExtrasCentimos > 0 && (
                  <div className="flex justify-between">
                    <span className="text-xs text-violet-400">{t("form.personalExtras")}</span>
                    <span className="text-xs font-semibold text-violet-400 font-display">
                      &minus; {currencySymbol}
                      {(totalExtrasCentimos / 100).toFixed(2)}
                    </span>
                  </div>
                )}
                <hr className="border-border/50" />
                <div className="flex justify-between">
                  <span className="text-xs text-accent">Shared &divide; {members.length}</span>
                  <span className="text-xs font-bold text-accent font-display">
                    {currencySymbol}
                    {members.length > 0
                      ? (sharedPool / 100 / members.length).toFixed(2)
                      : "0.00"}{" "}
                    each
                  </span>
                </div>
              </div>

              {/* Member rows */}
              {members.map((member) => {
                const extraVal = extras[member.memberId] || "";
                const extraCentimos = Math.round(Number.parseFloat(extraVal || "0") * 100);
                const hasExtra = extraCentimos > 0;
                const personSplit = extrasSplits.find((s) => s.memberId === member.memberId);
                const basePerPerson = members.length > 0 ? sharedPool / members.length : 0;

                return (
                  <div
                    key={member.memberId}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-lg border transition-colors ${
                      hasExtra
                        ? "bg-violet-500/5 border-violet-500/15"
                        : "bg-transparent border-border/30"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <MemberInitial name={member.displayName} />
                      <div>
                        <div className="text-sm">{getMemberLabel(member)}</div>
                        <div className="text-[10px] text-fg-muted">
                          {(basePerPerson / 100).toFixed(2)}
                          {hasExtra && (
                            <span className="text-violet-400">
                              {" "}
                              + {(extraCentimos / 100).toFixed(2)} extra
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1 w-20">
                        <span className="text-[10px] text-violet-400 font-semibold">+</span>
                        <Input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0"
                          value={extraVal}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                            setExtras((prev) => ({ ...prev, [member.memberId]: e.target.value }))
                          }
                          className={`h-7 text-xs text-right ${hasExtra ? "border-violet-500/20" : ""}`}
                        />
                      </div>
                      <div className="w-px h-4 bg-border" />
                      <span
                        className={`text-sm font-bold font-display min-w-[4rem] text-right ${
                          hasExtra ? "text-violet-400" : "text-accent"
                        }`}
                      >
                        {currencySymbol}
                        {personSplit ? (personSplit.amount / 100).toFixed(2) : "0.00"}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Total check */}
              {(() => {
                const total = extrasSplits.reduce((s, sp) => s + sp.amount, 0);
                const ok =
                  amountCentimos > 0 && validateSplitAmounts(amountCentimos, [total]).valid;
                return (
                  <div
                    className={`flex justify-between px-3 py-2.5 rounded-lg ${
                      ok ? "bg-positive/8" : "bg-negative/8"
                    }`}
                  >
                    <span className={`text-xs ${ok ? "text-positive" : "text-negative"}`}>
                      {ok
                        ? t("form.totalMatches")
                        : t("form.offBy", {
                            amount: `${currencySymbol}${((total - amountCentimos) / 100).toFixed(2)}`,
                          })}
                      {ok &&
                        totalExtrasCentimos > 0 &&
                        ` \u00b7 ${t("form.extrasTotal", { amount: (totalExtrasCentimos / 100).toFixed(2) })}`}
                    </span>
                    <span
                      className={`text-sm font-bold font-display ${ok ? "text-positive" : "text-negative"}`}
                    >
                      {currencySymbol}
                      {(total / 100).toFixed(2)}
                    </span>
                  </div>
                );
              })()}

              {/* Hint when no extras yet */}
              {totalExtrasCentimos === 0 && (
                <div className="px-3 py-2.5 rounded-lg bg-surface-raised border border-dashed border-border/50">
                  <p className="text-xs text-fg-muted leading-relaxed">
                    <span className="text-fg-secondary font-semibold">{t("form.example")}</span>{" "}
                    {t("form.extrasExample", { amount: 38 })}
                  </p>
                </div>
              )}
            </div>
          )}
          {/* ─── SPLITTING ALONE CTA ─── */}
          {members.length < 2 && (
            <div className="mt-4 rounded-xl bg-gradient-to-br from-accent/10 to-gold-400/10 border border-dashed border-accent/20 p-4">
              <div className="flex items-center gap-2.5 mb-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent/15 border border-accent/20 text-accent text-base">
                  +
                </div>
                <div>
                  <div className="text-sm font-semibold">{t("form.splittingAlone")}</div>
                  <div className="text-xs text-fg-secondary">{t("form.addMembersHint")}</div>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs text-accent border-accent/20 bg-accent/10 hover:bg-accent/15"
                  disabled
                >
                  {t("form.addFromFriends")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1 text-xs text-gold-400 border-gold-400/20 bg-gold-400/10 hover:bg-gold-400/15"
                  onClick={onAddMember}
                  disabled={!onAddMember}
                >
                  {t("form.addByName")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Spacer for fixed bottom bar on mobile */}
      <div className="h-28 md:hidden" />

      <div className="fixed bottom-0 left-0 right-0 z-40 bg-surface border-t border-border px-4 pt-3 pb-4 md:static md:bg-transparent md:border-0 md:px-0 md:pt-0 md:pb-0">
        <Button
          type="submit"
          data-testid="expense-submit"
          className="w-full"
          size="lg"
          disabled={isPending || isRefreshingMembers || !description.trim() || amountCentimos <= 0}
        >
          {isPending ? t("saving") : submitLabel}
        </Button>
        <div className="flex justify-between px-1 pt-2">
          <span className="text-xs text-fg-muted">
            {splitMode === SPLIT_TYPES.EVEN
              ? `${t("form.splitEvenly")} \u00b7 ${selectedSplitMembers.size} of ${members.length}`
              : splitMode === SPLIT_TYPES.AMOUNTS
                ? `${t("form.byAmount")} \u00b7 manual`
                : `${t("form.sharedExtras")} \u00b7 ${totalExtrasCentimos > 0 ? t("form.extrasTotal", { amount: `${currencySymbol}${(totalExtrasCentimos / 100).toFixed(2)}` }) : "no extras yet"}`}
          </span>
          <span className="text-sm font-bold text-gold-400 font-display">
            {currencySymbol}
            {(amountCentimos / 100).toFixed(2)}
          </span>
        </div>
      </div>
    </form>
  );
}
