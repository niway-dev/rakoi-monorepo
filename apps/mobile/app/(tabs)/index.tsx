import { router, useFocusEffect } from "expo-router";
import { useMutationState, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { Avatar } from "@/components/marea/avatar";
import { IconButton, SmallButton } from "@/components/marea/buttons";
import { useCurrencyPreference } from "@/components/marea/currency";
import { Fab } from "@/components/marea/fab";
import { FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { CardFact, MoneyCard } from "@/components/marea/number-card";
import { Screen, SectionHeading, TabHeader } from "@/components/marea/screen";
import { Notice, PendingScreen } from "@/components/marea/states";
import { useMarea } from "@/components/marea/theme";
import { Caption, Txt } from "@/components/marea/text";
import {
  useAnswerPayment,
  useAnswerFriendRequest,
  useUnreadCount,
} from "@/features/notifications/hooks";
import { FriendRequestSheet } from "@/features/notifications/friend-request-sheet";
import { SettleSheet } from "@/features/expenses/settle-sheet";
import { netByCurrency } from "@/features/groups/net-summary";
import { useHomeTodo, useRemindDebt } from "@/features/home/hooks";
import { buildHomeSummary } from "@/features/home/summary";
import { isRemindPending, withHandled } from "@/features/home/todo";
import type { HandledEntry, TodoItem, TodoSection } from "@/features/home/todo";
import { useRatesLatest } from "@/features/rates/hooks";
import { refreshWithRates } from "@/features/rates/refresh";
import { entryIdOf, isEntryActionPending } from "@/features/wallet/entry-actions";
import { useConfirmEntry, useUnconfirmEntry } from "@/features/wallet/hooks";
import { walletKeys } from "@/features/wallet/query-keys";
import { apiErrorStatus, errorMessage } from "@/lib/error-message";
import { initials } from "@/lib/names";
import { plural } from "@/lib/plural";

function ActivityBell({ unread }: { unread: number }) {
  const { colors } = useMarea();
  const { t } = useI18n();
  return (
    <View>
      <IconButton
        icon={Bell}
        label={unread > 0 ? t.home.activityUnread(unread) : t.home.activity}
        onPress={() => router.push("/activity")}
      />
      {unread > 0 ? (
        <View
          pointerEvents="none"
          style={[styles.dot, { backgroundColor: colors.wink, borderColor: colors.page }]}
        />
      ) : null}
    </View>
  );
}

function TodoRow({
  item,
  done,
  right,
  last,
  onPress,
}: {
  item: TodoItem;
  done: boolean;
  right?: ReactNode;
  last: boolean;
  onPress?: () => void;
}) {
  const { colors } = useMarea();
  const { t } = useI18n();
  const body = (
    <>
      <Avatar letters={initials(item.who)} />
      <View style={styles.todoMain}>
        <Txt weight={500} numberOfLines={2} color={done ? colors.text2 : colors.text}>
          {item.title}
        </Txt>
        <Caption numberOfLines={2} color={done ? colors.winkText : colors.text2}>
          {done ? t.home.done : item.detail}
        </Caption>
      </View>
    </>
  );
  return (
    <View
      style={[
        styles.todo,
        !last && { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
      ]}
    >
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={({ pressed }) => [styles.todoTap, pressed && styles.pressed]}
        >
          {body}
        </Pressable>
      ) : (
        <View style={styles.todoTap}>{body}</View>
      )}
      {right ? <View style={styles.todoAction}>{right}</View> : null}
    </View>
  );
}

export default function HomeScreen() {
  const { locale, t } = useI18n();
  const { currency: preferredCurrency } = useCurrencyPreference();
  const qc = useQueryClient();
  const home = useHomeTodo();
  const rates = useRatesLatest();
  const { data: unread = 0 } = useUnreadCount();
  const confirmPayment = useAnswerPayment();
  const confirmEntry = useConfirmEntry();
  const unconfirmEntry = useUnconfirmEntry();
  const acceptFriend = useAnswerFriendRequest();
  const remind = useRemindDebt();
  const pendingConfirmEntries = useMutationState({
    filters: { mutationKey: walletKeys.confirmEntry, status: "pending" },
    select: (mutation) => entryIdOf(mutation.state.variables),
  }).filter((id): id is string => typeof id === "string");
  const pendingUnconfirmEntries = useMutationState({
    filters: { mutationKey: walletKeys.unconfirmEntry, status: "pending" },
    select: (mutation) => mutation.state.variables as string | undefined,
  }).filter((id): id is string => typeof id === "string");
  // A bill being skipped in Billetera is not confirmed from here meanwhile.
  const skippingEntries = useMutationState({
    filters: { mutationKey: walletKeys.skipEntry, status: "pending" },
  });
  const [handled, setHandled] = useState<Record<string, HandledEntry>>({});
  const [settlingKey, setSettlingKey] = useState<string | null>(null);
  const [request, setRequest] = useState<{ who: string; friendshipId: string } | null>(null);
  const inFlight = useRef(false);
  const pendingRef = useRef({
    confirmPayment: false,
    confirmEntry: false,
    unconfirmEntry: false,
    acceptFriend: false,
    remind: false,
  });
  useEffect(() => {
    pendingRef.current = {
      confirmPayment: confirmPayment.isPending,
      confirmEntry: confirmEntry.isPending,
      unconfirmEntry: unconfirmEntry.isPending,
      acceptFriend: acceptFriend.isPending,
      remind: remind.isPending,
    };
  }, [
    confirmPayment.isPending,
    confirmEntry.isPending,
    unconfirmEntry.isPending,
    acceptFriend.isPending,
    remind.isPending,
  ]);
  const resetConfirmPayment = confirmPayment.reset;
  const resetConfirmEntry = confirmEntry.reset;
  const resetUnconfirmEntry = unconfirmEntry.reset;
  const resetAcceptFriend = acceptFriend.reset;
  const resetRemind = remind.reset;
  const resetErrors = useCallback(() => {
    // Never reset a mutation in flight: it drops its per-call callbacks.
    if (!pendingRef.current.confirmPayment) resetConfirmPayment();
    if (!pendingRef.current.confirmEntry) resetConfirmEntry();
    if (!pendingRef.current.unconfirmEntry) resetUnconfirmEntry();
    if (!pendingRef.current.acceptFriend) resetAcceptFriend();
    if (!pendingRef.current.remind) resetRemind();
  }, [resetConfirmPayment, resetConfirmEntry, resetUnconfirmEntry, resetAcceptFriend, resetRemind]);
  const header = <TabHeader title="Rakoi" action={<ActivityBell unread={unread} />} />;

  // A handled row stays until the screen reloads or loses focus; errors clear on focus too.
  useFocusEffect(
    useCallback(() => {
      resetErrors();
      return () => {
        setHandled({});
        setSettlingKey(null);
      };
    }, [resetErrors, setHandled, setSettlingKey]),
  );

  const refresh = () => {
    resetErrors();
    setHandled({});
    setSettlingKey(null);
    return refreshWithRates(
      () => home.refetch(),
      () => rates.refetch(),
    );
  };

  // The sheet always reads the live debt, never a snapshot taken when it opened.
  const settlingItem = settlingKey
    ? [...home.todo.now, ...home.todo.later].find((item) => item.id === settlingKey)
    : null;
  const settlingAction = settlingItem?.action?.kind === "settle" ? settlingItem.action : null;

  if (home.isPending) return <PendingScreen header={header} onRetry={refresh} />;
  if (!home.hasData && home.isError) {
    return <PendingScreen header={header} error={t.home.loadError} onRetry={refresh} />;
  }

  const shown = withHandled(home.todo, handled);
  const pendingCount = shown.now.filter((item) => !handled[item.id]).length;
  const countLabel =
    pendingCount === 0 ? t.home.nothingPending : plural(pendingCount, t.nouns.pending);
  const busy =
    confirmPayment.isPending ||
    confirmEntry.isPending ||
    unconfirmEntry.isPending ||
    pendingConfirmEntries.length > 0 ||
    pendingUnconfirmEntries.length > 0 ||
    skippingEntries.length > 0 ||
    acceptFriend.isPending ||
    remind.isPending;

  function markDone(item: TodoItem, section: TodoSection, shownIndex: number) {
    setHandled((previous) => ({ ...previous, [item.id]: { item, section, index: shownIndex } }));
  }

  function act(item: TodoItem, section: TodoSection, index: number) {
    const action = item.action;
    if (!action) return;
    if (action.kind === "settle") {
      resetErrors();
      setSettlingKey(item.id);
      return;
    }
    if (inFlight.current) return;
    if (action.kind === "confirmEntry" && isEntryActionPending(qc, "confirm", action.entryId)) {
      return;
    }
    inFlight.current = true;
    resetErrors();
    const done = () => markDone(item, section, index);
    const settled = () => {
      inFlight.current = false;
    };
    if (action.kind === "confirmPayment") {
      confirmPayment.mutate(
        { paymentId: action.paymentId, groupId: action.groupId, received: true },
        { onSuccess: done, onSettled: settled },
      );
    } else if (action.kind === "confirmEntry") {
      confirmEntry.mutate(
        { entryId: action.entryId, amount: action.amount, note: action.note },
        { onSuccess: done, onSettled: settled },
      );
    } else if (action.kind === "acceptFriend") {
      acceptFriend.mutate(
        { friendshipId: action.friendshipId, accept: true },
        { onSuccess: done, onSettled: settled },
      );
    } else if (action.kind === "remind") {
      remind.mutate(
        {
          groupId: action.groupId,
          debtorMemberId: action.debtorMemberId,
          amount: action.amount,
          currency: action.currency,
        },
        { onSuccess: done, onSettled: settled },
      );
    }
  }

  function undo(item: TodoItem) {
    if (item.action?.kind !== "confirmEntry") return;
    if (inFlight.current) return;
    const entryId = item.action.entryId;
    if (isEntryActionPending(qc, "unconfirm", entryId)) return;
    inFlight.current = true;
    resetErrors();
    unconfirmEntry.mutate(entryId, {
      onSuccess: () =>
        setHandled((previous) => {
          const next = { ...previous };
          delete next[item.id];
          return next;
        }),
      onSettled: () => {
        inFlight.current = false;
      },
    });
  }

  function actionPending(item: TodoItem): boolean {
    const action = item.action;
    if (!action) return false;
    if (action.kind === "confirmPayment") {
      return confirmPayment.isPending && confirmPayment.variables?.paymentId === action.paymentId;
    }
    if (action.kind === "confirmEntry") {
      return (
        pendingConfirmEntries.includes(action.entryId) ||
        (confirmEntry.isPending && confirmEntry.variables?.entryId === action.entryId)
      );
    }
    if (action.kind === "acceptFriend") {
      return acceptFriend.isPending && acceptFriend.variables?.friendshipId === action.friendshipId;
    }
    if (action.kind === "remind") {
      return remind.isPending && isRemindPending(remind.variables, action);
    }
    return false;
  }

  function undoPending(item: TodoItem): boolean {
    if (item.action?.kind !== "confirmEntry") return false;
    return (
      pendingUnconfirmEntries.includes(item.action.entryId) ||
      (unconfirmEntry.isPending && unconfirmEntry.variables === item.action.entryId)
    );
  }

  function openRow(item: TodoItem) {
    if (item.kind === "friend") {
      if (handled[item.id] || item.action?.kind !== "acceptFriend") return;
      setRequest({ who: item.who, friendshipId: item.action.friendshipId });
      return;
    }
    if (item.kind === "payment") {
      router.push("/activity");
      return;
    }
    if (item.kind === "bill" || item.kind === "income") {
      router.push("/wallet");
      return;
    }
    if (item.groupId) router.push(`/group/${item.groupId}/balances`);
  }

  function rightFor(item: TodoItem, done: boolean, section: TodoSection, index: number) {
    if (done) {
      if (!item.undo) return null;
      return (
        <SmallButton
          label={t.home.undo}
          loading={undoPending(item)}
          disabled={busy}
          onPress={() => undo(item)}
        />
      );
    }
    if (!item.actionLabel || !item.action) return null;
    return (
      <SmallButton
        label={item.actionLabel}
        loading={actionPending(item)}
        disabled={busy}
        onPress={() => act(item, section, index)}
      />
    );
  }

  const incomeEntryIds = new Set(
    [...shown.now, ...shown.later]
      .filter((item) => item.kind === "income")
      .map((item) => (item.action?.kind === "confirmEntry" ? item.action.entryId : "")),
  );
  const errors = [
    confirmPayment.isError
      ? {
          key: "confirmPayment",
          message: errorMessage(confirmPayment.error, t.activity.confirmError, t),
        }
      : null,
    confirmEntry.isError
      ? {
          key: "confirmEntry",
          message: errorMessage(
            confirmEntry.error,
            confirmEntry.variables && incomeEntryIds.has(confirmEntry.variables.entryId)
              ? t.wallet.incomeConfirmError
              : t.wallet.confirmError,
            t,
          ),
        }
      : null,
    unconfirmEntry.isError
      ? {
          key: "unconfirmEntry",
          message: errorMessage(unconfirmEntry.error, t.home.undoError, t),
        }
      : null,
    acceptFriend.isError
      ? {
          key: "acceptFriend",
          message: errorMessage(acceptFriend.error, t.activity.friendAnswerError, t),
        }
      : null,
    remind.isError
      ? {
          key: "remind",
          message:
            apiErrorStatus(remind.error) === 429
              ? t.home.remindSent
              : errorMessage(remind.error, t.home.remindError, t),
        }
      : null,
  ].filter((error): error is { key: string; message: string } => error !== null);

  const summary = home.groups
    ? buildHomeSummary({
        nets: netByCurrency(home.groups),
        preferredCurrency,
        rates: rates.data,
        locale,
        t,
      })
    : null;
  const empty = shown.now.length === 0 && shown.later.length === 0;

  return (
    <>
      <Screen
        header={header}
        onRefresh={refresh}
        fab={<Fab label={t.home.fab} onPress={() => router.push("/add")} />}
      >
        {summary ? (
          <>
            <MoneyCard
              amount={Math.abs(summary.net)}
              currency={summary.currency}
              label={summary.label}
              footer={
                <>
                  <CardFact>{summary.owedLabel}</CardFact>
                  <CardFact>{summary.owesLabel}</CardFact>
                </>
              }
            />
            {summary.rateNote ? (
              <Caption style={styles.other}>{summary.rateNote}</Caption>
            ) : (
              summary.others.map((other) => (
                <Caption key={other.currency} style={styles.other}>
                  {other.label}
                </Caption>
              ))
            )}
          </>
        ) : null}

        {home.isError ? (
          <Notice action={t.common.retry} onAction={refresh}>
            {t.home.partialError}
          </Notice>
        ) : null}

        {errors.map((error) => (
          <FormError key={error.key}>{error.message}</FormError>
        ))}

        <SectionHeading action={<Caption>{countLabel}</Caption>}>{t.home.nowTitle}</SectionHeading>
        {shown.now.map((item, i) => (
          <TodoRow
            key={item.id}
            item={item}
            done={Boolean(handled[item.id])}
            right={rightFor(item, Boolean(handled[item.id]), "now", i)}
            last={i === shown.now.length - 1}
            onPress={() => openRow(item)}
          />
        ))}

        {empty ? <Notice>{t.home.empty}</Notice> : null}

        {shown.later.length > 0 ? (
          <>
            <SectionHeading>{t.home.laterTitle}</SectionHeading>
            {shown.later.map((item, i) => (
              <TodoRow
                key={item.id}
                item={item}
                done={Boolean(handled[item.id])}
                right={rightFor(item, Boolean(handled[item.id]), "later", i)}
                last={i === shown.later.length - 1}
                onPress={() => openRow(item)}
              />
            ))}
          </>
        ) : null}
      </Screen>

      {settlingAction ? (
        <SettleSheet
          groupId={settlingAction.groupId}
          debt={settlingAction.debt}
          pending={settlingAction.pending}
          payable={settlingAction.payable}
          creditorIsOffline={settlingAction.creditorIsOffline}
          names={settlingAction.names}
          currentMemberId={settlingAction.currentMemberId}
          currency={settlingAction.currency}
          onClose={() => setSettlingKey(null)}
        />
      ) : null}

      {request ? (
        <FriendRequestSheet
          who={request.who}
          friendshipId={request.friendshipId}
          onAnswered={() => setRequest(null)}
          onClose={() => setRequest(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  other: { paddingTop: 10 },
  dot: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
  },
  todo: { flexDirection: "row", alignItems: "center", gap: 12 },
  todoTap: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 70,
  },
  todoMain: { flex: 1, minWidth: 0 },
  todoAction: { flexShrink: 0 },
  pressed: { opacity: 0.6 },
});
