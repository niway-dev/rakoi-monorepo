import * as stylex from "@stylexjs/stylex";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent } from "@rakoi/web-ui/v2";
import { colors, layout, radius } from "@rakoi/web-ui/lib/tokens.stylex";
import { brand } from "@rakoi/web-ui/lib/rakoi.stylex";
import { text } from "@rakoi/web-ui/lib/rakoi-text.stylex";
import { ArrowRight, Layers, Shield, Smartphone, Users, Wallet } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";

export const Route = createFileRoute("/")({
  component: HomePage,
});

export function HomePage() {
  const t = useTranslations("home");
  const context = Route.useRouteContext();
  const { isAuthenticated } = context;

  const syllables = [
    { syllable: t("name.ra"), word: t("name.rakiy"), meaning: t("name.toSplit") },
    { syllable: t("name.ko"), word: t("name.qori"), meaning: t("name.money") },
    { syllable: t("name.i"), word: t("name.ayni"), meaning: t("name.reciprocity") },
  ];

  const features = [
    {
      icon: Users,
      title: t("features.groups"),
      description: t("features.groupsDesc"),
    },
    {
      icon: Wallet,
      title: t("features.tracking"),
      description: t("features.trackingDesc"),
    },
    {
      icon: Layers,
      title: t("features.debts"),
      description: t("features.debtsDesc"),
    },
    {
      icon: Shield,
      title: t("features.settlements"),
      description: t("features.settlementsDesc"),
    },
    {
      icon: Smartphone,
      title: t("features.currency"),
      description: t("features.currencyDesc"),
    },
    {
      icon: ArrowRight,
      title: t("features.invites"),
      description: t("features.invitesDesc"),
    },
  ];

  return (
    <div data-ui="v2" {...stylex.props(styles.page)}>
      <section {...stylex.props(styles.hero)}>
        <div aria-hidden="true" {...stylex.props(styles.glow)} />
        <div {...stylex.props(styles.heroContent)}>
          <img src="/logo.svg" alt="Rakoi" {...stylex.props(styles.logo)} />
          <div>
            <h1 {...stylex.props(text.title, styles.display)}>{t("hero.title")}</h1>
            <h2 {...stylex.props(text.title, styles.display, styles.displayAccent)}>
              {t("hero.subtitle")}
            </h2>
          </div>
          <p {...stylex.props(styles.lead)}>{t("hero.desc")}</p>
          <div {...stylex.props(styles.actions)}>
            {isAuthenticated ? (
              <Button size="lg" nativeButton={false} render={<Link to="/groups" />}>
                {t("hero.ctaDashboard")} <ArrowRight size={16} aria-hidden="true" />
              </Button>
            ) : (
              <>
                <Button size="lg" nativeButton={false} render={<Link to="/auth/signup" />}>
                  {t("hero.ctaStart")} <ArrowRight size={16} aria-hidden="true" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  nativeButton={false}
                  render={<Link to="/auth/login" />}
                >
                  {t("hero.ctaSignIn")}
                </Button>
              </>
            )}
          </div>
        </div>
      </section>

      <section {...stylex.props(styles.section, styles.story)}>
        <p {...stylex.props(styles.eyebrow)}>{t("name.heading")}</p>
        <h2 {...stylex.props(text.title, styles.sectionTitle)}>{t("name.subheading")}</h2>
        <p {...stylex.props(styles.storyText)}>{t("name.from")}</p>
        <ul {...stylex.props(styles.syllables)}>
          {syllables.map((item) => (
            <li key={item.syllable} {...stylex.props(styles.syllable)}>
              <p {...stylex.props(styles.syllableMark)}>{item.syllable}</p>
              <p {...stylex.props(styles.syllableWord)}>{item.word}</p>
              <p {...stylex.props(styles.syllableMeaning)}>{item.meaning}</p>
            </li>
          ))}
        </ul>
      </section>

      <section {...stylex.props(styles.section, styles.features)}>
        <h2 {...stylex.props(text.title, styles.sectionTitle)}>{t("features.heading")}</h2>
        <div {...stylex.props(styles.featureGrid)}>
          {features.map((feature) => (
            <Card key={feature.title}>
              <CardContent style={styles.feature}>
                <div {...stylex.props(styles.featureIcon)}>
                  <feature.icon size={16} aria-hidden="true" />
                </div>
                <h3 {...stylex.props(styles.featureTitle)}>{feature.title}</h3>
                <p {...stylex.props(styles.featureText)}>{feature.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section {...stylex.props(styles.section, styles.cta)}>
        <Card style={styles.ctaCard}>
          <CardContent style={styles.ctaContent}>
            <h2 {...stylex.props(text.title, styles.sectionTitle)}>
              {isAuthenticated ? t("cta.authenticatedHeading") : t("cta.anonymousHeading")}
            </h2>
            <p {...stylex.props(styles.ctaText)}>
              {isAuthenticated ? t("cta.authenticatedSubheading") : t("cta.anonymousSubheading")}
            </p>
            <Button
              size="lg"
              nativeButton={false}
              render={<Link to={isAuthenticated ? "/groups" : "/auth/signup"} />}
            >
              {isAuthenticated ? t("cta.authenticatedButton") : t("cta.anonymousButton")}{" "}
              <ArrowRight size={16} aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>
      </section>

      <footer {...stylex.props(styles.footer)}>
        <p {...stylex.props(styles.footerText)}>{t("footer")}</p>
      </footer>
    </div>
  );
}

const WIDE = "@media (min-width: 640px)";
const MEDIUM = "@media (min-width: 768px)";
const LARGE = "@media (min-width: 1024px)";

const styles = stylex.create({
  page: {
    minHeight: "100vh",
  },
  hero: {
    paddingBlock: { default: 80, [MEDIUM]: 112 },
    paddingInline: layout.space4,
    position: "relative",
  },
  glow: {
    backgroundImage: `radial-gradient(ellipse at center, color-mix(in oklab, ${brand.cyan} 12%, transparent) 0%, transparent 70%)`,
    height: 300,
    insetInline: 0,
    marginInline: "auto",
    maxWidth: 600,
    pointerEvents: "none",
    position: "absolute",
    top: 0,
  },
  heroContent: {
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    gap: layout.space8,
    marginInline: "auto",
    maxWidth: 672,
    position: "relative",
    textAlign: "center",
  },
  logo: {
    height: 64,
    width: "auto",
  },
  display: {
    fontSize: { default: 48, [MEDIUM]: 60 },
    fontWeight: 800,
    margin: 0,
  },
  displayAccent: {
    color: brand.textAccent,
  },
  lead: {
    color: colors.mutedForeground,
    fontSize: 16,
    lineHeight: 1.6,
    margin: 0,
    maxWidth: 480,
  },
  actions: {
    alignItems: "stretch",
    alignSelf: { default: "stretch", [WIDE]: "center" },
    display: "flex",
    flexDirection: { default: "column", [WIDE]: "row" },
    gap: layout.space3,
  },
  section: {
    boxSizing: "content-box",
    marginInline: "auto",
    paddingInline: layout.space4,
    textAlign: "center",
  },
  story: {
    maxWidth: 672,
    paddingBlock: 48,
  },
  eyebrow: {
    color: colors.mutedForeground,
    fontSize: 12,
    fontWeight: 600,
    letterSpacing: "0.1em",
    marginBottom: layout.space6,
    marginTop: 0,
    textTransform: "uppercase",
  },
  sectionTitle: {
    fontSize: 24,
  },
  storyText: {
    color: colors.mutedForeground,
    fontSize: 14,
    lineHeight: 1.6,
    marginBlock: layout.space6,
    marginInline: "auto",
    maxWidth: 512,
  },
  syllables: {
    display: "grid",
    gap: layout.space4,
    gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
    listStyleType: "none",
    margin: 0,
    padding: 0,
  },
  syllable: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderRadius: radius.xl,
    borderStyle: "solid",
    borderWidth: 1,
    padding: layout.space4,
  },
  syllableMark: {
    color: brand.textAccent,
    fontSize: 24,
    fontWeight: 800,
    margin: 0,
  },
  syllableWord: {
    fontSize: 13,
    fontWeight: 600,
    marginBlock: layout.space2,
  },
  syllableMeaning: {
    color: colors.mutedForeground,
    fontSize: 13,
    margin: 0,
  },
  features: {
    maxWidth: 1024,
    paddingBlock: 64,
  },
  featureGrid: {
    display: "grid",
    gap: 14,
    gridTemplateColumns: {
      default: "minmax(0, 1fr)",
      [MEDIUM]: "repeat(2, minmax(0, 1fr))",
      [LARGE]: "repeat(3, minmax(0, 1fr))",
    },
    marginTop: 40,
    textAlign: "start",
  },
  feature: {
    display: "flex",
    flexDirection: "column",
    gap: layout.space3,
    padding: 20,
  },
  featureIcon: {
    alignItems: "center",
    backgroundColor: colors.secondary,
    borderRadius: radius.lg,
    color: brand.textAccent,
    display: "flex",
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  featureTitle: {
    fontSize: 14,
    fontWeight: 700,
    margin: 0,
  },
  featureText: {
    color: colors.mutedForeground,
    fontSize: 13,
    lineHeight: 1.6,
    margin: 0,
  },
  cta: {
    maxWidth: 672,
    paddingBlock: 64,
  },
  ctaCard: {
    borderColor: brand.borderStrong,
    boxShadow: `0 0 40px color-mix(in oklab, ${brand.cyan} 8%, transparent)`,
  },
  ctaContent: {
    alignItems: "center",
    display: "flex",
    flexDirection: "column",
    gap: 20,
    padding: 40,
  },
  ctaText: {
    color: colors.mutedForeground,
    fontSize: 14,
    margin: 0,
  },
  footer: {
    borderTopColor: colors.border,
    borderTopStyle: "solid",
    borderTopWidth: 1,
    paddingBlock: layout.space8,
    paddingInline: layout.space4,
  },
  footerText: {
    color: colors.mutedForeground,
    fontSize: 12,
    margin: 0,
    textAlign: "center",
  },
});
