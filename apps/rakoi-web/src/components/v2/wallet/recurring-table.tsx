import * as stylex from "@stylexjs/stylex";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslations } from "@rakoi/i18n";
import type { GroupRecurringRow, RecurringBillRow } from "@rakoi/api-contract";
import type { LedgerCategory } from "@rakoi/domain/constants";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import { Switch, toast } from "@rakoi/web-ui/v2";
import { captureException } from "@/lib/analytics";
import { orpc } from "@/lib/api-client";
import { CATEGORY_KEYS } from "../add/keys";
import { categoryFor } from "../add/wallet-model";
import {
  DataTable,
  DataTableBody,
  DataTableCell,
  DataTableHeadCell,
  DataTableHeader,
  DataTableRow,
} from "../primitives/data-table";
import { formatShellMoney } from "../shell/money";
import { monthlyShare } from "./recurring-model";

const NARROW = "@media (max-width: 560px)";

const styles = stylex.create({
  // The table keeps its cells on one line; what is written by a person wraps.
  concept: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    overflowWrap: "anywhere",
    whiteSpace: "normal",
  },
  name: {
    // A 44px target for a line of text; the row under it opens the same sheet.
    "::after": { bottom: -10, content: '""', left: 0, position: "absolute", right: 0, top: -10 },
    position: "relative",
    backgroundColor: "transparent",
    borderStyle: "none",
    color: "inherit",
    cursor: "pointer",
    fontFamily: "inherit",
    fontSize: "inherit",
    fontWeight: 600,
    minHeight: 24,
    overflowWrap: "anywhere",
    padding: 0,
    textAlign: "start",
  },
  shareName: {
    fontWeight: 600,
  },
  detail: {
    color: colors.mutedForeground,
    fontSize: 13,
    fontWeight: 400,
  },
  // Where the column for it has no room, the day is said under the name.
  narrowOnly: {
    display: { default: "none", [NARROW]: "inline" },
  },
  figure: {
    display: "flex",
    flexDirection: "column",
    fontWeight: 600,
  },
  // Taller than it looks: the track reaches 44px of touch.
  switch: {
    "::after": {
      bottom: -12,
      top: -12,
    },
  },
  link: {
    alignItems: "center",
    color: brand.textAccent,
    display: "inline-flex",
    fontSize: 14,
    fontWeight: 600,
    minHeight: 44,
  },
});

const FREQUENCY_KEYS = {
  weekly: "everyWeek",
  biweekly: "everyTwoWeeks",
  monthly: "everyMonth",
  yearly: "everyYear",
} as const;

export function RecurringTable({
  bills,
  shares,
  onEdit,
}: {
  bills: RecurringBillRow[];
  shares: GroupRecurringRow[];
  onEdit: (billId: string) => void;
}) {
  const t = useTranslations("walletRecurring");
  const tMonth = useTranslations("walletMonth");

  return (
    <DataTable label={t("goingOut")} minWidth={0}>
      <DataTableHeader>
        <DataTableRow>
          <DataTableHeadCell>{tMonth("colConcept")}</DataTableHeadCell>
          <DataTableHeadCell wideOnly>{t("colWhen")}</DataTableHeadCell>
          <DataTableHeadCell numeric>{tMonth("colAmount")}</DataTableHeadCell>
          <DataTableHeadCell numeric>{t("colActive")}</DataTableHeadCell>
        </DataTableRow>
      </DataTableHeader>
      <DataTableBody>
        {bills.map((bill) => (
          <BillRow key={bill.id} bill={bill} onEdit={onEdit} />
        ))}
        {shares.map((share) => (
          <ShareRow key={share.configId} share={share} />
        ))}
      </DataTableBody>
    </DataTable>
  );
}

function BillRow({ bill, onEdit }: { bill: RecurringBillRow; onEdit: (billId: string) => void }) {
  const t = useTranslations("walletRecurring");
  const tWallet = useTranslations("wallet");
  const when = t("monthlyOn", { day: String(bill.dueDayOfMonth) });
  // A category the list does not offer reads as "other".
  const category = tWallet(CATEGORY_KEYS[categoryFor("expense", bill.category as LedgerCategory)]);

  return (
    <DataTableRow testId="bill-card" onClick={() => onEdit(bill.id)}>
      <DataTableCell header>
        <div {...stylex.props(styles.concept)}>
          <button
            type="button"
            aria-label={t("editNamed", { name: bill.name })}
            aria-haspopup="dialog"
            data-testid="bill-edit"
            {...stylex.props(styles.name)}
            onClick={(event) => {
              event.stopPropagation();
              onEdit(bill.id);
            }}
          >
            {bill.name}
          </button>
          <span {...stylex.props(styles.detail)}>
            {bill.active ? category : `${category} · ${t("paused")}`}
          </span>
          <span {...stylex.props(styles.detail, styles.narrowOnly)}>{when}</span>
        </div>
      </DataTableCell>
      <DataTableCell wideOnly>{when}</DataTableCell>
      <DataTableCell numeric>
        <span {...stylex.props(styles.figure)}>{formatShellMoney(bill.amount, bill.currency)}</span>
      </DataTableCell>
      {/* The switch is not a way into the bill. */}
      <DataTableCell numeric onClick={(event) => event.stopPropagation()}>
        <ActiveSwitch bill={bill} />
      </DataTableCell>
    </DataTableRow>
  );
}

function ActiveSwitch({ bill }: { bill: RecurringBillRow }) {
  const t = useTranslations("walletRecurring");
  const queryClient = useQueryClient();
  const update = useMutation(
    orpc.wallet.updateBill.mutationOptions({
      // Pending until the list is back, so the switch never steps back.
      onSuccess: async () => {
        toast.success(t("updated"));
        await queryClient.invalidateQueries({ queryKey: orpc.wallet.key() });
      },
      onError: (error: Error) => {
        captureException(error, { source: "wallet:toggleBill" });
        toast.error(t("updateFailed"));
      },
    }),
  );

  return (
    <Switch
      style={styles.switch}
      aria-label={t("switchLabel", { name: bill.name })}
      data-testid="bill-toggle"
      checked={update.isPending ? Boolean(update.variables.active) : bill.active}
      // Not `disabled`, which would drop the keyboard's place.
      readOnly={update.isPending}
      onCheckedChange={(active) => {
        if (!update.isPending) update.mutate({ id: bill.id, active });
      }}
    />
  );
}

/** My part of something a group repeats. It is changed in the group. */
function ShareRow({ share }: { share: GroupRecurringRow }) {
  const t = useTranslations("walletRecurring");
  const tGroup = useTranslations("groupScreen");
  const key = FREQUENCY_KEYS[share.frequency as keyof typeof FREQUENCY_KEYS];
  const often = key ? tGroup(key) : share.frequency;
  const perMonth = share.frequency === "monthly" ? undefined : monthlyShare(share);

  return (
    <DataTableRow testId="share-row">
      <DataTableCell header>
        <div {...stylex.props(styles.concept)}>
          <span {...stylex.props(styles.shareName)}>{t("yourShare", { name: share.name })}</span>
          <span {...stylex.props(styles.detail)}>{share.groupName}</span>
          <span {...stylex.props(styles.detail, styles.narrowOnly)}>{often}</span>
        </div>
      </DataTableCell>
      <DataTableCell wideOnly>{often}</DataTableCell>
      <DataTableCell numeric>
        <span {...stylex.props(styles.figure)}>
          {formatShellMoney(share.userShare, share.currency)}
        </span>
        {perMonth !== undefined && (
          <span {...stylex.props(styles.concept, styles.detail)}>
            {t("aboutMonth", { amount: formatShellMoney(perMonth, share.currency) })}
          </span>
        )}
      </DataTableCell>
      <DataTableCell numeric>
        <Link
          to="/groups/$groupId"
          params={{ groupId: share.groupId }}
          aria-label={t("seeGroupNamed", { group: share.groupName })}
          {...stylex.props(styles.link)}
        >
          {t("seeGroup")}
        </Link>
      </DataTableCell>
    </DataTableRow>
  );
}
