import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { colors, layout } from "@rakoi/web-ui/lib/tokens.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";

/** Rendered inside whatever shell the missing path belongs to, so no `data-ui`. */
export function NotFound() {
  const t = useTranslations("publicPages");

  return (
    <div {...stylex.props(styles.root)}>
      <h1 {...stylex.props(text.title, styles.title)}>{t("pageNotFound")}</h1>
    </div>
  );
}

const styles = stylex.create({
  root: {
    padding: layout.space8,
    textAlign: "center",
  },
  title: {
    color: colors.foreground,
    fontSize: 20,
  },
});
