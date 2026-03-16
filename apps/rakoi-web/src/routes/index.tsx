import { createFileRoute, Link } from "@tanstack/react-router";
import { Button, Card, CardContent } from "@rakoi/web-ui";
import { ArrowRight, Layers, Shield, Smartphone, Users, Wallet } from "lucide-react";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  const context = Route.useRouteContext();
  const { isAuthenticated } = context;

  return (
    <div className="min-h-screen bg-linear-to-b from-background to-muted/20">
      {/* Hero Section */}
      <div className="container mx-auto px-4 py-16 md:py-24">
        <div className="max-w-4xl mx-auto text-center space-y-8">
          <div className="space-y-4">
            <svg width="120" height="120" viewBox="0 0 120 120" fill="none" className="mx-auto">
              <defs>
                <clipPath id="bL">
                  <rect x="0" y="0" width="60" height="120" />
                </clipPath>
                <clipPath id="bR">
                  <rect x="60" y="0" width="60" height="120" />
                </clipPath>
              </defs>
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="#FFBF00"
                fillOpacity="0.15"
                stroke="#FFBF00"
                strokeWidth="4"
                clipPath="url(#bL)"
              />
              <circle
                cx="60"
                cy="60"
                r="48"
                fill="#FFBF00"
                fillOpacity="0.15"
                stroke="#FFBF00"
                strokeWidth="4"
                clipPath="url(#bR)"
              />
              <text
                x="60"
                y="68"
                textAnchor="middle"
                fontFamily="system-ui"
                fontWeight="700"
                fontSize="32"
                fill="#FFBF00"
              >
                $
              </text>
            </svg>
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight">
              Split Expenses
              <span className="block text-primary mt-2">Without the Drama</span>
            </h1>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Track shared expenses with friends, roommates, or travel buddies. See who owes whom
              and settle up with simplified debts.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center pt-4">
            {isAuthenticated ? (
              <Link to="/groups">
                <Button size="lg" className="text-lg">
                  Go to Dashboard <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/auth/signup">
                  <Button size="lg" className="text-lg">
                    Get Started <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                </Link>
                <Link to="/auth/login">
                  <Button size="lg" variant="outline" className="text-lg">
                    Sign In
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Features Section */}
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-center mb-12">
            Everything You Need to Split Fair
          </h2>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Users className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-xl font-semibold">Groups</h3>
                <p className="text-muted-foreground">
                  Create groups for trips, roommates, or any shared spending. Invite members with a
                  simple code.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Wallet className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-xl font-semibold">Expense Tracking</h3>
                <p className="text-muted-foreground">
                  Log expenses with multiple payers, split equally among members, and keep a clear
                  history.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Layers className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-xl font-semibold">Simplified Debts</h3>
                <p className="text-muted-foreground">
                  Smart algorithm minimizes the number of transfers needed. Instead of everyone
                  paying everyone, settle with fewer payments.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Shield className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-xl font-semibold">Settlements</h3>
                <p className="text-muted-foreground">
                  Mark debts as paid and keep a full history of who settled what, so nothing gets
                  lost.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Smartphone className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-xl font-semibold">Multi-Currency</h3>
                <p className="text-muted-foreground">
                  Support for PEN and USD currencies. Each group picks its currency and amounts are
                  stored precisely in centimos.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-4 p-6">
                <div className="h-12 w-12 rounded-lg bg-primary/10 flex items-center justify-center">
                  <ArrowRight className="h-6 w-6 text-primary" />
                </div>
                <h3 className="text-xl font-semibold">Invite Links</h3>
                <p className="text-muted-foreground">
                  Share a group invite code so anyone can join with one click. Manage members with
                  admin controls.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* CTA Section */}
      <div className="container mx-auto px-4 py-16">
        <Card className="max-w-3xl mx-auto">
          <CardContent className="text-center space-y-6 p-12">
            <h2 className="text-3xl font-bold">
              {isAuthenticated ? "Your Groups Await" : "Ready to Split?"}
            </h2>
            <p className="text-lg text-muted-foreground">
              {isAuthenticated
                ? "Head to your groups to track expenses and settle up."
                : "Sign up and start splitting expenses with your friends."}
            </p>
            <Link to={isAuthenticated ? "/groups" : "/auth/signup"}>
              <Button size="lg" className="text-lg">
                {isAuthenticated ? "Go to Dashboard" : "Create Free Account"}{" "}
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Footer */}
      <footer className="container mx-auto px-4 py-8 border-t">
        <div className="text-center text-sm text-muted-foreground">
          <p>Rakoi — Split expenses, not friendships</p>
        </div>
      </footer>
    </div>
  );
}
