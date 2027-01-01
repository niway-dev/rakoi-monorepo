import * as stylex from "@stylexjs/stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { colors, typography } from "@rakoi/web-ui/lib/tokens.stylex";
import { Avatar, AvatarFallback, AvatarImage } from "@rakoi/web-ui/v2";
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

/**
 * Initials in a 40px circle, or the person's picture when there is one.
 * Decorative: the name is always written next to it.
 */
export function InitialsAvatar({ name, image }: { name: string; image?: string | null }) {
  return (
    <Avatar size="lg" aria-hidden="true">
      {image ? <AvatarImage src={image} alt="" /> : null}
      <AvatarFallback style={styles.fallback}>{getInitials(name)}</AvatarFallback>
    </Avatar>
  );
}
