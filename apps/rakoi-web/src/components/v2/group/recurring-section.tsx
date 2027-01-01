import * as stylex from "@stylexjs/stylex";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ellipsis, Plus } from "lucide-react";
import { useLocale, useTranslations } from "@rakoi/i18n";
import { RECURRING_FREQUENCIES } from "@rakoi/domain/constants";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Skeleton,
  Switch,
  toast,
} from "@rakoi/web-ui";
import { groupBalancesKeys } from "@/hooks/use-group-balances";
import { groupDetailKeys } from "@/hooks/use-group-detail";
import { groupKeys } from "@/hooks/use-groups";
import { recurringKeys, recurringQueryOptions } from "@/hooks/use-recurring-configs";
import { captureException, track } from "@/lib/analytics";
import { api, orpc } from "@/lib/api-client";
import { formatDay } from "../add/days";
import { useAddSheet } from "../add/use-add-sheet";
import { SectionHeader } from "../primitives/section-header";
import { formatShellMoney } from "../shell/money";
import { useDays } from "../wallet/use-days";
import { LoadFailure } from "./load-failure";

const styles = stylex.create({
  list: {
    listStyle: "none",
    margin: 0,
    padding: 0,
  },
  row: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    display: "flex",
    gap: 12,
    minHeight: 64,
  },
  text: {
    flexGrow: 1,
    minWidth: 0,
    overflowWrap: "anywhere",
    paddingBlock: 8,
  },
  name: {
    display: "block",
    fontWeight: 500,
  },
  detail: {
    color: colors.mutedForeground,
    display: "block",
    fontSize: 14,
  },
  square: {
    flexShrink: 0,
    height: 44,
    width: 44,
  },
  menuItem: {
    minHeight: 44,
  },
  empty: {
    color: colors.mutedForeground,
    margin: 0,
  },
  loading: {
    height: 64,
    width: "100%",
  },
});

const FREQUENCY_KEYS: Record<string, string> = {
  [RECURRING_FREQUENCIES.WEEKLY]: "everyWeek",
  [RECURRING_FREQUENCIES.BIWEEKLY]: "everyTwoWeeks",
  [RECURRING_FREQUENCIES.MONTHLY]: "everyMonth",
  [RECURRING_FREQUENCIES.YEARLY]: "everyYear",
};

type Config = NonNullable<
  Awaited<ReturnType<typeof api.recurring.getRecurringConfigs>>["data"]
>[number];

type RecurringProps = {
  groupId: string;
  currencyCode: string;
  currentMemberId: string;
  names: ReadonlyMap<string, string>;
  /** Only admins may add, pause or generate. */
  isAdmin: boolean;
};

/** The reasons the server gives for not generating, each with its own words. */
const GENERATE_ERRORS = [
  "ahead",
  "today",
  "payer_left",
  "no_participants",
  "split_mismatch",
  "invalid_schedule",
];

type GenerateFailure = Error & { data?: { reason?: string; periodStart?: string } };

/** How many members a config is limited to, or null when everyone takes part. */
function countMembers(memberIds: string | null | undefined): number | null {
  if (!memberIds) return null;
  try {
    const ids: unknown = JSON.parse(memberIds);
    return Array.isArray(ids) ? ids.length : null;
  } catch {
    return null;
  }
}

export function RecurringSection(props: RecurringProps) {
  const { groupId, isAdmin } = props;
  const t = useTranslations("groupScreen");
  const query = useQuery(recurringQueryOptions(groupId));
  const configs = query.data?.data;
  const addSheet = useAddSheet();

  const action = isAdmin ? (
    <Button
      variant="default"
      style={styles.square}
      aria-label={t("addRecurring")}
      onClick={addSheet.showRepeating}
    >
      <Plus size={20} aria-hidden="true" />
    </Button>
  ) : null;

  return (
    <section>
      <SectionHeader title={t("recurring")} action={action} />
      {query.isPending ? (
        <Skeleton style={styles.loading} />
      ) : !configs ? (
        <LoadFailure message={t("recurringFailed")} onRetry={() => void query.refetch()} />
      ) : configs.length === 0 ? (
        <p {...stylex.props(styles.empty)}>{t("recurringEmpty")}</p>
      ) : (
        <ul {...stylex.props(styles.list)}>
          {configs.map((config) => (
            <RecurringRow key={config.id} config={config} {...props} />
          ))}
        </ul>
      )}
    </section>
  );
}

function RecurringRow({
  config,
  groupId,
  currencyCode,
  currentMemberId,
  names,
  isAdmin,
}: RecurringProps & { config: Config }) {
  const t = useTranslations();
  const { locale } = useLocale();
  // The server renders this row too, so the year is decided by a day it agrees on.
  const { today } = useDays();
  const queryClient = useQueryClient();
  const label = `${config.name}, ${formatShellMoney(config.amount, currencyCode)}`;

  const toggle = useMutation({
    mutationFn: async (active: boolean) => {
      const result = await api.recurring.toggleRecurringConfig({
        configId: config.id,
        groupId,
        active,
      });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: async (_data, active) => {
      toast.success(t(active ? "recurring.resumedToast" : "recurring.pausedToast"));
      // The wallet lists my share of it too.
      await Promise.all(
        [recurringKeys.all, orpc.wallet.key()].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
    onError: (error: Error) => {
      captureException(error, { source: "toggle_recurring", groupId });
      toast.error(error.message || t("recurring.updateFailed"));
    },
  });

  const generate = useMutation({
    mutationFn: async () => {
      const result = await api.recurring.generateBillingPeriod({ configId: config.id, groupId });
      if (result.error) throw new Error(result.error.message);
    },
    onSuccess: () => {
      track("billing_period_generated");
      toast.success(t("recurring.generated"));
      // It adds an expense: the lists, the balances and the sidebar all change.
      for (const queryKey of [
        recurringKeys.all,
        groupDetailKeys.all,
        groupBalancesKeys.all,
        groupKeys.all,
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
    onError: (error: GenerateFailure) => {
      captureException(error, { source: "generate_billing_period", groupId });
      const { reason, periodStart } = error.data ?? {};
      toast.error(
        reason && GENERATE_ERRORS.includes(reason)
          ? t(`recurring.generateErrors.${reason}`, {
              date: periodStart ? formatDay(periodStart.slice(0, 10), locale, today) : "",
            })
          : error.message || t("recurring.generateFailed"),
      );
    },
  });

  const frequencyKey = FREQUENCY_KEYS[config.frequency];
  const frequency = frequencyKey ? t(`groupScreen.${frequencyKey}`) : config.frequency;
  const paidBy =
    config.payerId === currentMemberId
      ? t("groupScreen.youPay", { frequency })
      : t("groupScreen.memberPays", {
          frequency,
          name: names.get(config.payerId) ?? t("groupScreen.unnamed"),
        });
  // Only a config that leaves someone out stores its member ids.
  const takingPart = countMembers(config.memberIds);
  const detail = !config.isActive
    ? t("groupScreen.paused")
    : takingPart === null
      ? paidBy
      : `${paidBy} · ${t("groupScreen.inSplit", { count: String(takingPart) })}`;

  return (
    <li {...stylex.props(styles.row)}>
      <span {...stylex.props(styles.text)}>
        <span {...stylex.props(styles.name)}>{label}</span>
        <span {...stylex.props(styles.detail)}>{detail}</span>
        {config.isActive && config.nextDueDate && (
          <span {...stylex.props(styles.detail)}>
            {t("groupScreen.nextDue", {
              date: formatDay(config.nextDueDate.slice(0, 10), locale, today),
            })}
          </span>
        )}
      </span>
      {isAdmin && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                style={styles.square}
                aria-label={t("groupScreen.recurringOptions", { name: config.name })}
              />
            }
          >
            <Ellipsis size={20} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              style={styles.menuItem}
              disabled={!config.isActive || generate.isPending}
              onClick={() => generate.mutate()}
            >
              {t("recurring.generateNow")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Switch
        aria-label={label}
        checked={config.isActive}
        disabled={!isAdmin || toggle.isPending}
        onCheckedChange={(active) => toggle.mutate(active)}
      />
    </li>
  );
}
