// apps/rakoi-web/src/components/settlements/currency-balances-panel.tsx
import { useMemo } from "react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import { formatMoney } from "@rakoi/i18n/money";
import type { CurrencyCode } from "@rakoi/domain/money";

export type CurrencyDebt = {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  currency: string;
  amountMinor: number;
};

export type CurrencyBalancesPanelProps = {
  /** Per-currency simplified debts from getBalances (doc 04). Optional: absent on old API. */
  simplifiedDebtsByCurrency: CurrencyDebt[] | undefined;
};

/**
 * Display-only panel for multi-currency groups: shows who owes whom, grouped by
 * currency. Amounts are formatted exponent-aware (¥/CLP have 0 decimals) via the
 * shared money formatter — never the legacy /100 formatter. Renders nothing for
 * single-currency groups; the existing settlements section already covers those.
 */
export function CurrencyBalancesPanel({ simplifiedDebtsByCurrency }: CurrencyBalancesPanelProps) {
  const t = useTranslations("settlements");
  const { locale } = useLocale();
  const debts = simplifiedDebtsByCurrency ?? [];

  const byCurrency = useMemo(() => {
    const map = new Map<string, CurrencyDebt[]>();
    for (const d of debts) {
      const list = map.get(d.currency) ?? [];
      list.push(d);
      map.set(d.currency, list);
    }
    return map;
  }, [debts]);

  // Only meaningful when the group actually mixes currencies.
  if (byCurrency.size < 2) return null;

  const currencies = [...byCurrency.keys()].sort();

  return (
    <section className="mt-6" data-testid="currency-balances-panel">
      <h2 className="font-display font-bold text-base text-fg mb-1">{t("byCurrencyTitle")}</h2>
      <p className="text-xs text-fg-muted mb-3">{t("byCurrencyHint")}</p>
      <div className="space-y-4">
        {currencies.map((currency) => (
          <div key={currency}>
            <h3 className="font-display font-semibold text-sm text-fg-muted mb-2">{currency}</h3>
            <div className="space-y-1.5">
              {byCurrency.get(currency)!.map((d) => (
                <div
                  key={`${d.fromMemberId}-${d.toMemberId}-${currency}`}
                  className="flex items-center justify-between rounded-lg bg-surface px-3 py-2 text-sm"
                >
                  <span className="text-fg">
                    <span className="font-medium">{d.fromName}</span> {t("pays")}{" "}
                    <span className="font-medium">{d.toName}</span>
                  </span>
                  <span className="font-display font-bold text-fg tabular-nums">
                    {formatMoney(d.amountMinor, currency as CurrencyCode, locale)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
