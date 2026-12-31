import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { Spinner } from "@rakoi/web-ui/v2";
import { layout } from "@rakoi/web-ui/lib/tokens.stylex";

/** The router's pending state. It shows over old and new screens alike, so no `data-ui`. */
export default function Loader() {
  const t = useTranslations("publicPages");

  return (
    <div {...stylex.props(styles.root)}>
      <Spinner size={24} label={t("loading")} />
    </div>
  );
}

const styles = stylex.create({
  root: {
    alignItems: "center",
    display: "flex",
    height: "100%",
    justifyContent: "center",
    paddingTop: layout.space8,
  },
});
