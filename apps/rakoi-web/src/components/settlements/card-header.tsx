// apps/rakoi-web/src/components/settlements/card-header.tsx
import { Avatar, AvatarFallback, Badge } from "@rakoi/web-ui";
import { ArrowRight, ChevronDown } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";
import { formatAmount } from "@/lib/format";

export type CardHeaderProps = {
  debtorId: string;
  debtorName: string;
  creditorId: string;
  creditorName: string;
  amount: number;
  remainingAmount?: number;
  currencyCode: string;
  currentMemberId: string | undefined;
  status?: "pending" | "partial" | "settled";
  isExpanded: boolean;
  badgeText?: string;
  onToggle: () => void;
};

export function CardHeader(props: CardHeaderProps) {
  const t = useTranslations("settlements");
  const tCommon = useTranslations("common");
  const {
    debtorId,
    debtorName,
    creditorId,
    creditorName,
    amount,
    remainingAmount,
    currencyCode,
    currentMemberId,
    status = "pending",
    isExpanded,
    badgeText,
    onToggle,
  } = props;

  const debtorIsYou = debtorId === currentMemberId;
  const creditorIsYou = creditorId === currentMemberId;

  const amountClass =
    status === "settled"
      ? "text-positive"
      : debtorIsYou
        ? "text-negative"
        : creditorIsYou
          ? "text-positive"
          : "text-gold-400";

  return (
    <button
      type="button"
      onClick={onToggle}
      className="w-full text-left bg-transparent border-0 p-4 cursor-pointer"
    >
      <div className="flex items-center gap-3">
        <Avatar size="sm">
          <AvatarFallback className="bg-negative-muted text-negative font-bold">
            {debtorName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <ArrowRight className="size-3.5 text-fg-muted shrink-0" />
        <Avatar size="sm">
          <AvatarFallback className="bg-positive-muted text-positive font-bold">
            {creditorName.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>

        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-fg truncate">
            <span className={debtorIsYou ? "text-negative font-bold" : ""}>
              {debtorIsYou ? tCommon("you") : debtorName}
            </span>
            <span className="text-fg-muted"> {t("pays")} </span>
            <span className={creditorIsYou ? "text-positive font-bold" : ""}>
              {creditorIsYou ? tCommon("you") : creditorName}
            </span>
          </p>
          {badgeText && (
            <Badge className="hidden sm:inline-flex mt-1 text-[10px] bg-gold-muted text-gold-400 border-gold-400/20">
              {badgeText}
            </Badge>
          )}
        </div>

        <div className="hidden sm:block text-right shrink-0">
          <p
            className={`font-display font-extrabold text-xl tracking-tight ${amountClass} tabular-nums`}
          >
            {formatAmount(remainingAmount ?? amount, currencyCode)}
          </p>
          {remainingAmount !== undefined && remainingAmount !== amount && (
            <p className="text-[10px] text-fg-muted tabular-nums">
              {t("ofAmount", { amount: formatAmount(amount, currencyCode) })}
            </p>
          )}
        </div>
        <ChevronDown
          className={`size-4 text-fg-muted shrink-0 transition-transform ${isExpanded ? "rotate-180" : ""}`}
        />
      </div>

      {/* Mobile only: badge left + amount right on one row */}
      <div className="sm:hidden mt-2 flex items-center gap-2">
        {badgeText && (
          <Badge className="flex-1 min-w-0 text-[10px] bg-gold-muted text-gold-400 border-gold-400/20 truncate">
            {badgeText}
          </Badge>
        )}
        <div className={`text-right shrink-0 ${!badgeText ? "ml-auto" : ""}`}>
          <p
            className={`font-display font-extrabold text-xl tracking-tight ${amountClass} tabular-nums`}
          >
            {formatAmount(remainingAmount ?? amount, currencyCode)}
          </p>
          {remainingAmount !== undefined && remainingAmount !== amount && (
            <p className="text-[10px] text-fg-muted tabular-nums">
              {t("ofAmount", { amount: formatAmount(amount, currencyCode) })}
            </p>
          )}
        </div>
      </div>
    </button>
  );
}
