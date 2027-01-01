import { StyleSheet, View } from "react-native";

import { Cta } from "@/components/marea/buttons";
import { FormError } from "@/components/marea/field";
import { Sheet, SheetCancel } from "@/components/marea/sheet";
import { Title } from "@/components/marea/text";
import { useI18n } from "@/components/marea/i18n";
import { errorMessage } from "@/lib/error-message";
import { useAnswerFriendRequest } from "./hooks";

export function FriendRequestSheet({
  who,
  friendshipId,
  onAnswered,
  onClose,
}: {
  who: string;
  friendshipId: string;
  onAnswered: () => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const answer = useAnswerFriendRequest();
  const respond = (accept: boolean) =>
    answer.mutate({ friendshipId, accept }, { onSuccess: onAnswered });

  return (
    <Sheet label={t.activity.friendRequestLabel} onClose={onClose}>
      <Title size={20} style={styles.title}>
        {t.activity.friendRequestTitle(who)}
      </Title>
      <FormError>
        {answer.isError ? errorMessage(answer.error, t.activity.friendAnswerError, t) : null}
      </FormError>
      <View style={styles.actions}>
        <Cta
          label={t.activity.accept}
          loading={answer.isPending && answer.variables.accept}
          disabled={answer.isPending}
          onPress={() => respond(true)}
        />
        <Cta
          quiet
          label={t.activity.reject}
          loading={answer.isPending && !answer.variables.accept}
          disabled={answer.isPending}
          onPress={() => respond(false)}
        />
      </View>
      <SheetCancel label={t.activity.notNow} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { paddingBottom: 24 },
  actions: { gap: 12 },
});
