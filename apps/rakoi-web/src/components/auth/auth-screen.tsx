import * as stylex from "@stylexjs/stylex";
import { Link } from "@tanstack/react-router";
import { colors, layout } from "@rakoi/web-ui/lib/tokens.stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";

interface AuthScreenProps {
  title: string;
  /** The question above the link to the other auth page. */
  switchPrompt: string;
  switchLabel: string;
  switchTo: "/auth/login" | "/auth/signup";
  children: React.ReactNode;
}

export function AuthScreen({
  title,
  switchPrompt,
  switchLabel,
  switchTo,
  children,
}: AuthScreenProps) {
  return (
    <div data-ui="v2" {...stylex.props(styles.screen)}>
      <h1 {...stylex.props(text.title, styles.title)}>{title}</h1>
      {children}
      <p {...stylex.props(styles.switch)}>
        {switchPrompt}{" "}
        <Link to={switchTo} {...stylex.props(styles.link)}>
          {switchLabel}
        </Link>
      </p>
    </div>
  );
}

const styles = stylex.create({
  screen: {
    boxSizing: "border-box",
    marginInline: "auto",
    marginTop: 40,
    maxWidth: 448,
    padding: layout.space6,
    width: "100%",
  },
  title: {
    fontSize: 24,
    marginBottom: layout.space6,
    textAlign: "center",
  },
  switch: {
    color: colors.mutedForeground,
    fontSize: 14,
    margin: 0,
    marginTop: layout.space2,
    textAlign: "center",
  },
  link: {
    alignItems: "center",
    color: brand.textAccent,
    display: "inline-flex",
    fontWeight: 600,
    minHeight: 44,
    textDecorationLine: { default: "none", ":hover": "underline" },
  },
});
