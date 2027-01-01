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
    <Sheet label="Solicitud de amistad" onClose={onClose}>
      <Title size={20} style={styles.title}>{`${who} quiere agregarte a sus amigos`}</Title>
      <FormError>
        {answer.isError
          ? errorMessage(answer.error, "No pudimos enviar tu respuesta. Inténtalo otra vez.", t)
          : null}
      </FormError>
      <View style={styles.actions}>
        <Cta
          label="Aceptar"
          loading={answer.isPending && answer.variables.accept}
          disabled={answer.isPending}
          onPress={() => respond(true)}
        />
        <Cta
          quiet
          label="Rechazar"
          loading={answer.isPending && !answer.variables.accept}
          disabled={answer.isPending}
          onPress={() => respond(false)}
        />
      </View>
      <SheetCancel label="Ahora no" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { paddingBottom: 24 },
  actions: { gap: 12 },
});
