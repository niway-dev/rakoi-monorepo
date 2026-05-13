import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent } from "@rakoi/web-ui";
import { ArrowRight, Layers, Shield, Smartphone, Users, Wallet } from "lucide-react";
import { useTranslations } from "@rakoi/i18n";

export const Route = createFileRoute("/")({
  component: HomePage,
});

export function HomePage() {
  const t = useTranslations("home");
  const context = Route.useRouteContext();
  const { isAuthenticated } = context;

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
    <div className="min-h-screen bg-bg">
      {/* Hero Section */}
      <div className="relative container mx-auto px-4 py-20 md:py-28">
        {/* Accent glow */}
        <div
          className="pointer-events-none absolute inset-0 flex items-start justify-center"
          aria-hidden="true"
        >
          <div
            className="w-[600px] h-[300px] rounded-full"
            style={{
              background:
                "radial-gradient(ellipse at center, oklch(0.80 0.13 212 / 6%) 0%, transparent 70%)",
              filter: "blur(40px)",
            }}
          />
        </div>

        <div className="max-w-2xl mx-auto text-center space-y-8 relative">
          {/* Logo */}
          <img src="/logo.svg" alt="Rakoi" className="h-16 w-auto mx-auto" />

          {/* Headline */}
          <div className="space-y-1">
            <h1 className="font-display font-extrabold text-5xl md:text-6xl tracking-tight text-fg leading-[1.12]">
              {t("hero.title")}
            </h1>
            <h2 className="font-display font-extrabold text-5xl md:text-6xl tracking-tight text-accent leading-[1.12]">
              {t("hero.subtitle")}
            </h2>
          </div>

          <p className="text-base text-fg-secondary max-w-[480px] mx-auto leading-relaxed">
            {t("hero.desc")}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            {isAuthenticated ? (
              <Link to="/groups">
                <Button size="lg">
                  {t("hero.ctaDashboard")} <ArrowRight />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/auth/signup">
                  <Button size="lg">
                    {t("hero.ctaStart")} <ArrowRight />
                  </Button>
                </Link>
                <Link to="/auth/login">
                  <Button size="lg" variant="outline">
                    {t("hero.ctaSignIn")}
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Brand Story Section */}
      <div className="container mx-auto px-4 py-12">
        <div className="max-w-2xl mx-auto text-center space-y-6">
          <p className="text-xs uppercase tracking-widest text-fg-muted font-medium">
            {t("name.heading")}
          </p>
          <h2 className="font-display font-bold text-2xl text-fg tracking-tight">
            {t("name.subheading")}
          </h2>
          <p className="text-sm text-fg-secondary leading-relaxed max-w-lg mx-auto">
            {t("name.from")}
          </p>
          <div className="grid grid-cols-3 gap-4 pt-2">
            <div className="space-y-2 p-4 rounded-xl border border-border bg-surface">
              <p className="font-display font-extrabold text-2xl text-accent">{t("name.ra")}</p>
              <p className="text-xs font-medium text-fg">{t("name.rakiy")}</p>
              <p className="text-xs text-fg-secondary">{t("name.toSplit")}</p>
            </div>
            <div className="space-y-2 p-4 rounded-xl border border-border bg-surface">
              <p className="font-display font-extrabold text-2xl text-accent">{t("name.ko")}</p>
              <p className="text-xs font-medium text-fg">{t("name.qori")}</p>
              <p className="text-xs text-fg-secondary">{t("name.money")}</p>
            </div>
            <div className="space-y-2 p-4 rounded-xl border border-border bg-surface">
              <p className="font-display font-extrabold text-2xl text-accent">{t("name.i")}</p>
              <p className="text-xs font-medium text-fg">{t("name.ayni")}</p>
              <p className="text-xs text-fg-secondary">{t("name.reciprocity")}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-5xl mx-auto">
          <h2 className="font-display font-bold text-2xl text-fg text-center mb-10 tracking-tight">
            {t("features.heading")}
          </h2>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {features.map((feature) => (
              <Card key={feature.title}>
                <CardContent className="space-y-3 p-5">
                  <div className="size-9 rounded-lg bg-accent-muted border border-accent-border flex items-center justify-center">
                    <feature.icon className="size-4 text-accent" />
                  </div>
                  <h3 className="font-display font-bold text-sm text-fg">{feature.title}</h3>
                  <p className="text-fg-secondary text-xs/relaxed">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="container mx-auto px-4 py-16">
        <Card
          className="max-w-2xl mx-auto border-accent-border"
          style={{ boxShadow: "0 0 40px oklch(0.80 0.13 212 / 6%)" }}
        >
          <CardContent className="text-center space-y-5 p-10">
            <h2 className="font-display font-bold text-2xl text-fg tracking-tight">
              {isAuthenticated ? t("cta.authenticatedHeading") : t("cta.anonymousHeading")}
            </h2>
            <p className="text-fg-secondary text-sm">
              {isAuthenticated ? t("cta.authenticatedSubheading") : t("cta.anonymousSubheading")}
            </p>
            <Link to={isAuthenticated ? "/groups" : "/auth/signup"}>
              <Button size="lg">
                {isAuthenticated ? t("cta.authenticatedButton") : t("cta.anonymousButton")}{" "}
                <ArrowRight />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Footer */}
      <footer className="container mx-auto px-4 py-8 border-t border-border">
        <p className="text-center text-xs text-fg-muted">{t("footer")}</p>
      </footer>
    </div>
  );
}
