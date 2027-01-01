import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { SmallButton, TextButton } from "@/components/marea/buttons";
import { FormError } from "@/components/marea/field";
import { useI18n } from "@/components/marea/i18n";
import { PageTitle, Screen, StackHeader } from "@/components/marea/screen";
import { ConfirmSheet } from "@/components/marea/sheet";
import { Notice, PendingScreen } from "@/components/marea/states";
import type { FeedItem } from "@/features/notifications/feed";
import { FeedRow } from "@/features/notifications/feed-row";
import { FriendRequestSheet } from "@/features/notifications/friend-request-sheet";
import {
  useAnswerPayment,
  useFeed,
  useMarkAllRead,
  useMarkRead,
} from "@/features/notifications/hooks";
import { errorMessage } from "@/lib/error-message";

type PaymentItem = Extract<FeedItem, { kind: "payment" }>;

interface FriendRequest {
  who: string;
  friendshipId: string;
  notificationId: string;
}

export default function ActivityScreen() {
  const { t } = useI18n();
  const feed = useFeed();
  const confirmPayment = useAnswerPayment();
  const disputePayment = useAnswerPayment();
  const markRead = useMarkRead();
  const markAllRead = useMarkAllRead();
  const [disputing, setDisputing] = useState<PaymentItem | null>(null);
  const [request, setRequest] = useState<FriendRequest | null>(null);
  const header = <StackHeader />;

  if (feed.items.length === 0 && (feed.isPending || feed.isError)) {
    return (
      <PendingScreen
        header={header}
        error={feed.isPending ? null : t.activity.loadError}
        onRetry={feed.refetch}
      />
    );
  }

  function open(item: FeedItem) {
    if (item.kind === "expense") return router.push(`/group/${item.groupId}/expense/${item.id}`);
    if (item.kind === "payment") return router.push(`/group/${item.groupId}/balances`);
    if (item.target?.kind === "friend-request") {
      // It stays unread until it is answered.
      const { friendshipId } = item.target;
      return setRequest({ who: item.who, friendshipId, notificationId: item.id });
    }
    if (item.unread) markRead.mutate(item.id);
    if (item.target?.kind === "group") router.push(`/group/${item.target.groupId}`);
  }

  const hasUnread = feed.items.some((item) => item.kind === "notification" && item.unread);

  return (
    <>
      <Screen header={header} onRefresh={feed.refetch}>
        <PageTitle gap={8}>{t.activity.title}</PageTitle>
        {feed.isError ? (
          <Notice action={t.common.retry} onAction={feed.refetch}>
            {t.activity.partialError}
          </Notice>
        ) : null}
        {confirmPayment.isError ? (
          <FormError>{errorMessage(confirmPayment.error, t.activity.confirmError, t)}</FormError>
        ) : null}
        {markAllRead.isError ? (
          <FormError>{errorMessage(markAllRead.error, t.activity.markAllError, t)}</FormError>
        ) : null}
        {feed.items.map((item, i) => (
          <FeedRow
            key={`${item.kind}-${item.id}`}
            item={item}
            last={i === feed.items.length - 1}
            onPress={() => open(item)}
            actions={
              item.kind === "payment" ? (
                <>
                  <SmallButton
                    label={t.activity.received}
                    loading={
                      confirmPayment.isPending && confirmPayment.variables.paymentId === item.id
                    }
                    disabled={confirmPayment.isPending}
                    onPress={() =>
                      confirmPayment.mutate({
                        paymentId: item.id,
                        groupId: item.groupId,
                        received: true,
                      })
                    }
                  />
                  <TextButton
                    label={t.activity.notReceived}
                    disabled={confirmPayment.isPending}
                    style={styles.dispute}
                    onPress={() => {
                      disputePayment.reset();
                      setDisputing(item);
                    }}
                  />
                </>
              ) : null
            }
          />
        ))}
        {feed.items.length === 0 ? <Notice>{t.activity.empty}</Notice> : null}
        {hasUnread ? (
          <View style={styles.markAll}>
            <TextButton
              label={t.activity.markAllRead}
              loading={markAllRead.isPending}
              onPress={() => markAllRead.mutate()}
            />
          </View>
        ) : null}
      </Screen>

      {disputing ? (
        <ConfirmSheet
          title={t.activity.disputeTitle}
          body={t.activity.disputeBody(disputing.title)}
          confirm={t.activity.notReceived}
          loading={disputePayment.isPending}
          error={
            disputePayment.isError
              ? errorMessage(disputePayment.error, t.activity.disputeError, t)
              : null
          }
          onConfirm={() =>
            disputePayment.mutate(
              { paymentId: disputing.id, groupId: disputing.groupId, received: false },
              { onSuccess: () => setDisputing(null) },
            )
          }
          onClose={() => setDisputing(null)}
        />
      ) : null}
      {request ? (
        <FriendRequestSheet
          who={request.who}
          friendshipId={request.friendshipId}
          onAnswered={() => {
            markRead.mutate(request.notificationId);
            setRequest(null);
          }}
          onClose={() => setRequest(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  dispute: { paddingHorizontal: 12 },
  markAll: { paddingTop: 8 },
});
