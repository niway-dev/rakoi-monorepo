import * as stylex from "@stylexjs/stylex";
import { useRouterState } from "@tanstack/react-router";
import { useTranslations } from "@rakoi/i18n";
import { colors } from "@rakoi/web-ui/lib/tokens.stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";

/** The thin bar at the top of the window while a route loads. */
export function PendingIndicator() {
  const t = useTranslations("publicPages");
  const isLoading = useRouterState({ select: (s) => s.isLoading });
  if (!isLoading) return null;

  return (
    <div role="progressbar" aria-label={t("loading")} {...stylex.props(styles.track)}>
      <div {...stylex.props(styles.bar)} />
    </div>
  );
}

const slide = stylex.keyframes({
  from: { transform: "translateX(-150%)" },
  to: { transform: "translateX(250%)" },
});

const styles = stylex.create({
  track: {
    backgroundColor: `color-mix(in oklab, ${colors.border} 30%, transparent)`,
    height: 2,
    left: 0,
    overflow: "hidden",
    position: "fixed",
    right: 0,
    top: 0,
    zIndex: 60,
  },
  bar: {
    animationDuration: "0.9s",
    animationIterationCount: "infinite",
    animationName: {
      default: slide,
      "@media (prefers-reduced-motion: reduce)": "none",
    },
    animationTimingFunction: "ease-in-out",
    backgroundColor: brand.cyan,
    height: "100%",
    width: "50%",
  },
});
