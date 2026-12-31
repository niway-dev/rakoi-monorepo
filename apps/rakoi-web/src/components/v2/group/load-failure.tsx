import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import { Button } from "@rakoi/web-ui/v2";

const styles = stylex.create({
  root: {
    alignItems: "flex-start",
    display: "flex",
    flexDirection: "column",
    gap: 8,
  },
  message: {
    color: colors.mutedForeground,
    margin: 0,
  },
  retry: {
    height: 44,
  },
});

/** Something did not load: say so, and offer to try again. */
export function LoadFailure({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTranslations();
  return (
    <div role="alert" {...stylex.props(styles.root)}>
      <p {...stylex.props(styles.message)}>{message}</p>
      <Button variant="outline" style={styles.retry} onClick={onRetry}>
        {t("shell.retry")}
      </Button>
    </div>
  );
}
