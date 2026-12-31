import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { formStyles } from "./form-styles";

const styles = stylex.create({
  padded: {
    paddingInline: "clamp(16px, 7vw, 28px)",
  },
});

export function Failure({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTranslations("addSheet");
  return (
    <div>
      <p role="alert" {...stylex.props(formStyles.note)}>
        {message}
      </p>
      <button type="button" {...stylex.props(formStyles.textButton)} onClick={onRetry}>
        {t("retry")}
      </button>
    </div>
  );
}

/** What fills the sheet while there is no form to show. */
export function SheetMessage({ children }: { children: React.ReactNode }) {
  return <div {...stylex.props(styles.padded)}>{children}</div>;
}
