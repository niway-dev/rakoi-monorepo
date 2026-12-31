import * as stylex from "@stylexjs/stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Avatar, AvatarFallback } from "@rakoi/web-ui/v2";
import { getInitials } from "./initials";

const styles = stylex.create({
  fallback: {
    backgroundColor: colors.primary,
    color: brand.textAccent,
    fontFamily: typography.fontSans,
    fontSize: 13,
    fontWeight: 600,
    lineHeight: 1,
  },
});

/** Initials in a 40px circle. Decorative: the name is always written next to it. */
export function InitialsAvatar({ name }: { name: string }) {
  return (
    <Avatar size="lg" aria-hidden="true">
      <AvatarFallback style={styles.fallback}>{getInitials(name)}</AvatarFallback>
    </Avatar>
  );
}
