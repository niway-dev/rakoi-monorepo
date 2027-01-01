import { netLabel } from "@/features/groups/net-summary";
import type { CurrencyNet } from "@/features/groups/net-summary";
import { convertTotals } from "@/features/rates/convert-totals";
import type { RatesSnapshot } from "@/features/rates/convert-totals";
import type { Catalog } from "@/i18n";
import { formatDay } from "@/lib/dates";
import { formatAmount } from "@/lib/format";
import type { Locale } from "@/lib/locale-preference";

export interface HomeSummaryOther {
  currency: string;
  net: number;
  label: string;
}

export interface HomeSummaryView {
  currency: string;
  net: number;
  label: string;
  owedLabel: string;
  owesLabel: string;
  /** Set only when the totals were converted. */
  rateNote: string | null;
  others: HomeSummaryOther[];
}

export interface HomeSummaryInput {
  nets: CurrencyNet[] | null;
  preferredCurrency: string;
  rates: RatesSnapshot | null | undefined;
  locale: Locale;
  t: Catalog;
}

/** The money card of Inicio: converted to the preferred currency when possible, otherwise one line per currency. */
export function buildHomeSummary(input: HomeSummaryInput): HomeSummaryView | null {
  if (!input.nets) return null;
  const converted = convertTotals(
    input.nets.map((entry) => ({
      currency: entry.currency,
      values: { owed: entry.owed, owes: entry.owes },
    })),
    input.preferredCurrency,
    input.rates,
  );
  const owed = converted.values.owed ?? 0;
  const owes = converted.values.owes ?? 0;
  const net = owed - owes;
  const rateNote =
    converted.converted && converted.rateDate
      ? input.t.common.convertedWith(formatDay(converted.rateDate, input.locale))
      : null;
  return {
    currency: converted.currency,
    net,
    label: netLabel(net, input.t),
    owedLabel: input.t.common.youAreOwed(formatAmount(owed, converted.currency)),
    owesLabel: input.t.common.youOwe(formatAmount(owes, converted.currency)),
    rateNote,
    others: converted.others
      .map((other) => {
        const otherNet = (other.values.owed ?? 0) - (other.values.owes ?? 0);
        return {
          currency: other.currency,
          net: otherNet,
          label: input.t.home.otherCurrency(
            netLabel(otherNet, input.t),
            formatAmount(Math.abs(otherNet), other.currency),
          ),
        };
      })
      .filter((other) => other.net !== 0),
  };
}
