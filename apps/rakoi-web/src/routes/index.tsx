import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent } from "@rakoi/web-ui";
import { ArrowRight, Layers, Shield, Smartphone, Users, Wallet } from "lucide-react";

export const Route = createFileRoute("/")({
  component: HomePage,
});

const features = [
  {
    icon: Users,
    title: "Groups",
    description:
      "Create groups for trips, roommates, or any shared spending. Invite members with a simple code.",
  },
  {
    icon: Wallet,
    title: "Expense Tracking",
    description:
      "Log expenses with multiple payers, split equally among members, and keep a clear history.",
  },
  {
    icon: Layers,
    title: "Simplified Debts",
    description:
      "Smart algorithm minimizes the number of transfers needed — settle up with fewer payments.",
  },
  {
    icon: Shield,
    title: "Settlements",
    description:
      "Mark debts as paid and keep a full history of who settled what, so nothing gets lost.",
  },
  {
    icon: Smartphone,
    title: "Multi-Currency",
    description:
      "Support for PEN and USD currencies. Each group picks its currency and amounts are stored precisely.",
  },
  {
    icon: ArrowRight,
    title: "Invite Links",
    description:
      "Share a group invite code so anyone can join with one click. Manage members with admin controls.",
  },
];

function HomePage() {
  const context = Route.useRouteContext();
  const { isAuthenticated } = context;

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
              Split Expenses
            </h1>
            <h2 className="font-display font-extrabold text-5xl md:text-6xl tracking-tight text-accent leading-[1.12]">
              Without the Drama
            </h2>
          </div>

          <p className="text-base text-fg-secondary max-w-[480px] mx-auto leading-relaxed">
            Track shared expenses with friends, roommates, or travel buddies. See who owes whom and
            settle up with simplified debts.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            {isAuthenticated ? (
              <Link to="/groups">
                <Button size="lg">
                  Go to Dashboard <ArrowRight />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/auth/signup">
                  <Button size="lg">
                    Get Started <ArrowRight />
                  </Button>
                </Link>
                <Link to="/auth/login">
                  <Button size="lg" variant="outline">
                    Sign In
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
          <p className="text-xs uppercase tracking-widest text-fg-muted font-medium">The name</p>
          <h2 className="font-display font-bold text-2xl text-fg tracking-tight">
            Rakoi is more than a name
          </h2>
          <p className="text-sm text-fg-secondary leading-relaxed max-w-lg mx-auto">
            From Quechua: three words that define exactly what we do.
          </p>
          <div className="grid grid-cols-3 gap-4 pt-2">
            <div className="space-y-2 p-4 rounded-xl border border-border bg-surface">
              <p className="font-display font-extrabold text-2xl text-accent">RA</p>
              <p className="text-xs font-medium text-fg">rakiy</p>
              <p className="text-xs text-fg-secondary">to split</p>
            </div>
            <div className="space-y-2 p-4 rounded-xl border border-border bg-surface">
              <p className="font-display font-extrabold text-2xl text-accent">KO</p>
              <p className="text-xs font-medium text-fg">qori</p>
              <p className="text-xs text-fg-secondary">gold / money</p>
            </div>
            <div className="space-y-2 p-4 rounded-xl border border-border bg-surface">
              <p className="font-display font-extrabold text-2xl text-accent">I</p>
              <p className="text-xs font-medium text-fg">ayni</p>
              <p className="text-xs text-fg-secondary">reciprocity</p>
            </div>
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-5xl mx-auto">
          <h2 className="font-display font-bold text-2xl text-fg text-center mb-10 tracking-tight">
            Everything you need to split fair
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
              {isAuthenticated ? "Your Groups Await" : "Ready to Split?"}
            </h2>
            <p className="text-fg-secondary text-sm">
              {isAuthenticated
                ? "Head to your groups to track expenses and settle up."
                : "Sign up and start splitting expenses with your friends."}
            </p>
            <Link to={isAuthenticated ? "/groups" : "/auth/signup"}>
              <Button size="lg">
                {isAuthenticated ? "Go to Dashboard" : "Create Free Account"} <ArrowRight />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Footer */}
      <footer className="container mx-auto px-4 py-8 border-t border-border">
        <p className="text-center text-xs text-fg-muted">Rakoi — Split expenses, not friendships</p>
      </footer>
    </div>
  );
}
