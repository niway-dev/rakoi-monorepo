import { useId, type ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { formStyles } from "./form-styles";

type DestinationChipsProps = {
  groups: ReadonlyArray<{ id: string; name: string }>;
  groupId: string | null;
  toWallet: boolean;
  /** Left out when the place cannot change, as in editing. */
  onPickGroup?: (groupId: string) => void;
  onPickWallet?: () => void;
  /** The groups' own state, while they load or if they cannot. */
  children?: ReactNode;
};

/** "Where does it go?": My wallet first, then the groups. */
export function DestinationChips({
  groups,
  groupId,
  toWallet,
  onPickGroup,
  onPickWallet,
  children,
}: DestinationChipsProps) {
  const t = useTranslations("addSheet");
  const labelId = useId();

  return (
    <div>
      <p id={labelId} {...stylex.props(formStyles.label)}>
        {t("where")}
      </p>
      <div role="group" aria-labelledby={labelId} {...stylex.props(formStyles.chips)}>
        {onPickWallet && (
          <button
            type="button"
            aria-pressed={toWallet}
            {...stylex.props(formStyles.chip)}
            onClick={onPickWallet}
          >
            {t("myWallet")}
          </button>
        )}
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            aria-pressed={!toWallet && group.id === groupId}
            disabled={!onPickGroup}
            {...stylex.props(formStyles.chip)}
            onClick={() => onPickGroup?.(group.id)}
          >
            {group.name}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
