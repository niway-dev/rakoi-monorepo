import { useTranslations as useTranslationsBase } from "use-intl";
import type { MessageKey, MessageNamespace } from "./messages.generated";

type KeysInNamespace<N extends string> = MessageKey extends `${N}.${infer K}` ? K : never;

export function useTranslations<N extends MessageNamespace>(namespace: N) {
  const t = useTranslationsBase(namespace);
  return t as (key: KeysInNamespace<N>, params?: Record<string, string | number | Date>) => string;
}
