import { useState, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { useLocale, useTranslations } from "@rakoi/i18n";
import { CURRENCIES } from "@rakoi/domain/constants";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button, Skeleton } from "@rakoi/web-ui/v2";
import { dateLocale } from "@/lib/format";
import { DisputeSheet } from "../group/settle-up/dispute-sheet";
import { LoadFailure } from "../group/load-failure";
import { RecordSheet } from "../group/settle-up/record-sheet";
import { sameDebt } from "../group/settle-up/settle-model";
import { AmountCard } from "../primitives/amount-card";
import { SectionHeader } from "../primitives/section-header";
import { CreateGroupDialog } from "../shell/create-group-dialog";
import { JoinGroupDialog } from "../shell/join-group-dialog";
import { formatShellMoney, splitShellMoney } from "../shell/money";
import type { FocusSection } from "../wallet/keep-focus";
import { pageStyles } from "../wallet/page-styles";
import type { BillItem, CurrencyTotal, DebtItem, InboxItem, PaymentItem } from "./inbox-model";
import { InboxNews } from "./inbox-news";
import { BillRow, DebtRow, PaymentRow, RequestRow, type BillState } from "./inbox-rows";
import { useInbox } from "./use-inbox";

/** How many rows of what can wait show before "See more". */
const LATER_SHOWN = 3;

const styles = stylex.create({
  // Both headings can take focus. As wide as their text, the ring stays a rectangle.
  title: {
    fontSize: 34,
    margin: 0,
    width: "fit-content",
  },
  date: {
    color: colors.mutedForeground,
    margin: 0,
    paddingBlockStart: 4,
  },
  header: {
    paddingBlockEnd: 24,
  },
  stack: {
    display: "flex",
    flexDirection: "column",
    gap: 16,
    paddingBlockEnd: 16,
  },
  sections: {
    display: "flex",
    flexDirection: "column",
    gap: 24,
  },
  section: {
    display: "flex",
    flexDirection: "column",
    gap: 4,
  },
  list: {
    margin: 0,
    padding: 0,
  },
  note: {
    color: colors.mutedForeground,
    margin: 0,
    paddingBlock: 8,
  },
  more: {
    alignSelf: "flex-start",
    height: 44,
    paddingInline: 0,
  },
  callout: {
    display: "flex",
    flexDirection: "column",
    gap: 8,
    paddingBlockEnd: 8,
  },
  calloutTitle: {
    fontSize: 20,
    margin: 0,
    width: "fit-content",
  },
  actions: {
    display: "flex",
    flexWrap: "wrap",
    gap: 8,
  },
  button: {
    height: 44,
  },
});

/*
 * Answering the last row waiting takes its section along, so the keyboard goes
 * to whatever stands in its place.
 */
const standIn = (here: boolean) =>
  here ? { tabIndex: -1, "data-focus-heading": "now" satisfies FocusSection } : undefined;

/** "Jueves 31 de diciembre", for the day the person is in. */
function longDay(day: string, locale: string) {
  const words = new Intl.DateTimeFormat(dateLocale(locale), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));
  const plain = locale === "es" ? words.replace(",", "") : words;
  return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/** Where I stand across my groups, each currency apart. */
function TotalsCard({ totals }: { totals: CurrencyTotal[] }) {
  const t = useTranslations("inbox");
  const [first, ...more] = totals.map(({ currency, net }) => ({
    label: t(net > 0 ? "inFavor" : net < 0 ? "overallOwe" : "allSquare"),
    ...splitShellMoney(Math.abs(net), currency),
  }));
  const sum = (side: "owed" | "owe") => {
    const some = totals.filter((total) => total[side] !== 0);
    return some.length > 0
      ? some.map((total) => formatShellMoney(total[side], total.currency)).join(" · ")
      : formatShellMoney(0, totals[0]?.currency ?? CURRENCIES.PEN);
  };

  return (
    <AmountCard
      {...first!}
      more={more}
      footerStart={t("owedToYou", { amount: sum("owed") })}
      footerEnd={t("youOwe", { amount: sum("owe") })}
    />
  );
}

function Section({
  focusKey,
  title,
  empty,
  children,
  more,
}: {
  focusKey: FocusSection;
  title: string;
  /** What to say when it has no rows; `null` when there is no saying. */
  empty: string | null;
  children: ReactNode[];
  more?: ReactNode;
}) {
  // With a load failure there is nothing true to say about an empty section.
  if (children.length === 0 && empty === null) return null;

  return (
    <section aria-label={title} {...stylex.props(styles.section)}>
      <SectionHeader title={title} focusKey={focusKey} />
      {children.length > 0 ? (
        <ul {...stylex.props(styles.list)}>{children}</ul>
      ) : (
        empty && <p {...stylex.props(styles.note)}>{empty}</p>
      )}
      {more}
    </section>
  );
}

/** What waits on me across my groups and my wallet, and what others did. */
export function InboxScreen() {
  const t = useTranslations("inbox");
  const tFriends = useTranslations("friends");
  // The shell words are asked for by their full key, as the shell asks for them.
  const tRoot = useTranslations();
  const { locale } = useLocale();

  // Bills marked as paid here, kept on their rows so they can be undone.
  const [kept, setKept] = useState<ReadonlyMap<string, { bill: BillItem; state: BillState }>>(
    new Map(),
  );
  const data = useInbox({
    unnamed: t("unnamed"),
    kept: [...kept.values()].map((entry) => entry.bill),
  });
  const { inbox, failed, today } = data;

  const [expanded, setExpanded] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  // The last figures each sheet showed, for when it slides away or the row goes.
  const [recording, setRecording] = useState<{ item: DebtItem; open: boolean } | null>(null);
  const [disputing, setDisputing] = useState<{ item: PaymentItem; open: boolean } | null>(null);

  // An open sheet follows the balances, so a retry never sends old figures.
  const live = recording?.open
    ? inbox.later.find(
        (item): item is DebtItem => item.kind === "debt" && item.key === recording.item.key,
      )
    : undefined;
  if (live && !sameDebt(live.debt, recording!.item.debt)) setRecording({ item: live, open: true });
  const recorded = live ?? recording?.item;

  const row = (item: InboxItem, section: FocusSection) => {
    switch (item.kind) {
      case "payment":
        return (
          <PaymentRow
            key={item.key}
            item={item}
            onDispute={() => setDisputing({ item, open: true })}
          />
        );
      case "bill":
        return (
          <BillRow
            key={item.key}
            item={item}
            section={section}
            today={today}
            state={kept.get(item.key)?.state}
            onState={(state) =>
              setKept((current) => {
                const next = new Map(current);
                if (state) next.set(item.key, { bill: item, state });
                else next.delete(item.key);
                return next;
              })
            }
          />
        );
      case "request":
        return <RequestRow key={item.key} item={item} />;
      case "debt":
        return (
          <DebtRow key={item.key} item={item} onRecord={() => setRecording({ item, open: true })} />
        );
    }
  };

  const anyFailed = failed.groups || failed.balances.length > 0 || failed.bills || failed.requests;
  const noGroups = !data.hasGroups && !failed.groups;
  const nothing = inbox.now.length === 0 && inbox.later.length === 0 && !anyFailed;
  const hidden = inbox.later.length - LATER_SHOWN;

  return (
    <div {...stylex.props(pageStyles.root)}>
      <header {...stylex.props(styles.header)}>
        <h1
          {...stylex.props(text.title, styles.title)}
          // A load failure leaves an empty section out, with nothing in its place.
          {...standIn(anyFailed && inbox.now.length === 0)}
        >
          {t("title")}
        </h1>
        <p {...stylex.props(styles.date)}>{longDay(today, locale)}</p>
      </header>

      {data.loading ? (
        <div role="status" aria-label={t("loading")} {...stylex.props(pageStyles.loading)}>
          <Skeleton style={pageStyles.loadingCard} />
          <Skeleton style={pageStyles.loadingRows} />
        </div>
      ) : (
        <>
          {anyFailed && (
            <div {...stylex.props(styles.stack)}>
              {failed.groups && (
                <LoadFailure message={t("groupsFailed")} onRetry={data.retry.groups} />
              )}
              {failed.balances.length > 0 && (
                <LoadFailure
                  message={t("balancesFailed", { groups: failed.balances.join(", ") })}
                  onRetry={data.retry.balances}
                />
              )}
              {failed.bills && (
                <LoadFailure message={t("billsFailed")} onRetry={data.retry.bills} />
              )}
              {failed.requests && (
                <LoadFailure
                  message={tFriends("loadRequestsFailed")}
                  onRetry={data.retry.requests}
                />
              )}
            </div>
          )}

          {/* Without every group's figures a total would be wrong. */}
          {data.complete && !noGroups && <TotalsCard totals={inbox.totals} />}

          <div {...stylex.props(pageStyles.columns)}>
            <div {...stylex.props(pageStyles.main, styles.sections)}>
              {noGroups && (
                <div {...stylex.props(styles.callout)}>
                  <h2 {...stylex.props(text.title, styles.calloutTitle)} {...standIn(nothing)}>
                    {tRoot("shell.emptyTitle")}
                  </h2>
                  <p {...stylex.props(styles.note)}>{tRoot("shell.emptyDescription")}</p>
                  <div {...stylex.props(styles.actions)}>
                    <Button style={styles.button} onClick={() => setCreateOpen(true)}>
                      {tRoot("shell.newGroup")}
                    </Button>
                    <Button
                      variant="outline"
                      style={styles.button}
                      onClick={() => setJoinOpen(true)}
                    >
                      {tRoot("shell.joinGroup")}
                    </Button>
                  </div>
                </div>
              )}
              {nothing ? (
                !noGroups && (
                  <div {...stylex.props(styles.callout)}>
                    <h2 {...stylex.props(text.title, styles.calloutTitle)} {...standIn(true)}>
                      {t("emptyTitle")}
                    </h2>
                    <p {...stylex.props(styles.note)}>{t("emptyDesc")}</p>
                  </div>
                )
              ) : (
                <>
                  <Section
                    focusKey="now"
                    title={t("yourTurn")}
                    empty={anyFailed ? null : t("nothingNow")}
                  >
                    {inbox.now.map((item) => row(item, "now"))}
                  </Section>
                  <Section
                    focusKey="later"
                    title={t("noRush")}
                    empty={anyFailed ? null : t("nothingLater")}
                    more={
                      hidden > 0 && (
                        <Button
                          variant="link"
                          style={styles.more}
                          aria-expanded={expanded}
                          onClick={() => setExpanded(!expanded)}
                        >
                          {expanded ? t("seeLess") : t("seeMore", { n: String(hidden) })}
                        </Button>
                      )
                    }
                  >
                    {(expanded ? inbox.later : inbox.later.slice(0, LATER_SHOWN)).map((item) =>
                      row(item, "later"),
                    )}
                  </Section>
                </>
              )}
            </div>
            <div {...stylex.props(pageStyles.side)}>
              <InboxNews groups={data.groups} />
            </div>
          </div>
        </>
      )}

      {recording && recorded && (
        <RecordSheet
          groupId={recorded.groupId}
          debt={recorded.debt}
          gone={recording.open && !live}
          name={recorded.name}
          // Only the one who is owed sends reminders, and this debt is mine to pay.
          canRemindInApp={false}
          noAccount={recorded.offline}
          open={recording.open}
          onOpenChange={(open) =>
            // Only for its own debt: a late answer must not close another's sheet.
            setRecording((current) =>
              current?.item.key === recorded.key ? { ...current, open } : current,
            )
          }
        />
      )}
      {disputing && (
        <DisputeSheet
          groupId={disputing.item.groupId}
          payment={disputing.item.payment}
          name={disputing.item.name}
          open={disputing.open}
          onOpenChange={(open) =>
            setDisputing((current) =>
              current?.item.key === disputing.item.key ? { ...current, open } : current,
            )
          }
        />
      )}
      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} />
      <JoinGroupDialog open={joinOpen} onOpenChange={setJoinOpen} />
    </div>
  );
}
