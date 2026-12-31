import * as stylex from "@stylexjs/stylex";
import { useTranslations } from "@rakoi/i18n";
import { Button } from "@rakoi/web-ui/v2";
import { colors, layout } from "@rakoi/web-ui/lib/tokens.stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { authClient } from "@/lib/auth/auth-client";

/** What replaces the whole app when rendering throws. It carries its own header. */
export function ErrorFallback({ error }: { error: unknown }) {
  const t = useTranslations("publicPages");

  // Log the real error for Cloudflare observability — never show it to users
  console.error("[ErrorFallback]", error);

  const handleSignOut = async () => {
    try {
      await authClient.signOut();
    } catch {
      // Ignore sign-out errors — we're redirecting anyway
    }
    window.location.href = "/auth/login";
  };

  return (
    <div data-ui="v2" {...stylex.props(styles.root)}>
      <header {...stylex.props(styles.header)}>
        <a href="/groups" {...stylex.props(styles.brand)}>
          <img src="/logo.svg" alt="Rakoi" {...stylex.props(styles.logo)} />
          <span aria-hidden="true" {...stylex.props(text.title, styles.wordmark)}>
            Rakoi
          </span>
        </a>
        <Button variant="outline" onClick={handleSignOut}>
          {t("errorSignOut")}
        </Button>
      </header>

      <main data-testid="error-fallback" {...stylex.props(styles.main)}>
        <div {...stylex.props(styles.content)}>
          <div aria-hidden="true" {...stylex.props(styles.mark)}>
            !!
          </div>
          <h1 {...stylex.props(text.title, styles.title)}>{t("errorTitle")}</h1>
          <p {...stylex.props(styles.description)}>{t("errorDesc")}</p>
          <div {...stylex.props(styles.actions)}>
            <Button onClick={() => window.location.reload()}>{t("errorReload")}</Button>
            <a href="/groups" {...stylex.props(styles.home)}>
              {t("errorHome")}
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}

const styles = stylex.create({
  root: {
    minHeight: "100svh",
  },
  header: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderBottomColor: colors.border,
    borderBottomStyle: "solid",
    borderBottomWidth: 1,
    boxSizing: "border-box",
    display: "flex",
    height: 57,
    justifyContent: "space-between",
    left: 0,
    paddingInline: layout.space4,
    position: "fixed",
    right: 0,
    top: 0,
    zIndex: 50,
  },
  brand: {
    alignItems: "center",
    color: colors.foreground,
    display: "flex",
    gap: layout.space2,
    minHeight: 44,
    textDecoration: "none",
  },
  logo: {
    flexShrink: 0,
    height: 30,
    width: "auto",
  },
  wordmark: {
    fontSize: 17,
  },
  main: {
    alignItems: "center",
    boxSizing: "border-box",
    display: "flex",
    justifyContent: "center",
    minHeight: "100svh",
    padding: layout.space8,
    // Clears the fixed header on short windows.
    paddingTop: 57,
  },
  content: {
    maxWidth: 448,
    textAlign: "center",
  },
  mark: {
    color: brand.textAccent,
    fontSize: 48,
    marginBottom: layout.space4,
  },
  title: {
    fontSize: 20,
    marginBottom: layout.space2,
  },
  description: {
    color: colors.mutedForeground,
    margin: 0,
    marginBottom: layout.space6,
  },
  actions: {
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    gap: layout.space3,
  },
  home: {
    alignItems: "center",
    color: colors.mutedForeground,
    display: "inline-flex",
    fontSize: 14,
    minHeight: 44,
    textDecoration: "underline",
  },
});
