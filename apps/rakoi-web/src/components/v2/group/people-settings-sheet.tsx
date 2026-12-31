import { useRef } from "react";
import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import type { BalancesData, GroupDetailResult } from "@rakoi/api-contract";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@rakoi/web-ui/v2";
import { DeleteGroup } from "./people-settings/delete-group";
import { GroupFields } from "./people-settings/group-fields";
import { PeopleSection } from "./people-settings/people-section";
import { ShareSection } from "./people-settings/share-section";

const styles = stylex.create({
  content: {
    color: colors.foreground,
    fontFamily: typography.fontSans,
    gap: 28,
    lineHeight: 1.4,
    maxWidth: "100%",
    paddingBlock: 24,
    paddingInline: 28,
    width: 456,
  },
  title: {
    fontSize: 24,
    lineHeight: 1.3,
    paddingInlineEnd: 32,
  },
});

type PeopleSettingsSheetProps = {
  detail: GroupDetailResult;
  /** Absent until the balances load, and when they fail to. */
  data: BalancesData | undefined;
  open: boolean;
  onClose: () => void;
};

/** Who is in the group, how to invite them, and the group's own settings. */
export function PeopleSettingsSheet({ detail, data, open, onClose }: PeopleSettingsSheetProps) {
  const { group, members, currentMemberId } = detail;
  const t = useTranslations("peopleSettings");
  const tCommon = useTranslations("common");
  const isAdmin = members.find((member) => member.id === currentMemberId)?.role === "admin";
  // Focus goes to the sheet itself: on the first field it would raise the
  // keyboard on a phone.
  const panel = useRef<HTMLDivElement>(null);

  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        ref={panel}
        initialFocus={panel}
        closeLabel={tCommon("close")}
        style={styles.content}
        data-testid="people-panel"
      >
        <SheetHeader>
          <SheetTitle style={styles.title}>{t("title")}</SheetTitle>
        </SheetHeader>
        <GroupFields group={group} isAdmin={isAdmin} />
        <PeopleSection
          groupId={group.id}
          members={members}
          currentMemberId={currentMemberId}
          isAdmin={isAdmin}
          data={data}
        />
        <ShareSection group={group} isAdmin={isAdmin} />
        {isAdmin && <DeleteGroup group={group} currentMemberId={currentMemberId} data={data} />}
      </SheetContent>
    </Sheet>
  );
}
