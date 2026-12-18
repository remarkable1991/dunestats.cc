import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { LfgAlertListener } from "@/components/LfgAlertListener";
import { FloatingBubbles } from "@/components/FloatingBubbles";
import { useSpDailyCheckin } from "@/hooks/use-sp-daily-checkin";
import { OverdueLeaguePrompt } from "@/components/OverdueLeague";
import { LeagueVoidPrompt } from "@/components/LeagueVoid";
import { usePresenceHeartbeat } from "@/hooks/use-presence";
import { useSpReferralRedeem } from "@/hooks/use-sp-referral";
import { Footer } from "@/components/Footer";
import { MergeSuggestion } from "@/components/MergeSuggestion";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Dune: Imperium Digital stats, leaders & ELO · Strategy Arena" },
      { name: "description", content: "Community hub for Dune: Imperium Digital: leader stats and win rates, ELO leaderboards, League lobbies, match history and tournaments." },
      { name: "author", content: "Strategy Arena" },
      { property: "og:title", content: "Dune: Imperium Digital stats, leaders & ELO · Strategy Arena" },
      { property: "og:description", content: "Community hub for Dune: Imperium Digital: leader stats and win rates, ELO leaderboards, League lobbies, match history and tournaments." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "Dune: Imperium Digital stats, leaders & ELO · Strategy Arena" },
      { name: "twitter:description", content: "Community hub for Dune: Imperium Digital: leader stats and win rates, ELO leaderboards, League lobbies, match history and tournaments." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/sCTnIQjXKQN7y7KIi38nQhzNp6b2/social-images/social-1782411561290-1.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/sCTnIQjXKQN7y7KIi38nQhzNp6b2/social-images/social-1782411561290-1.webp" },
      { name: "google-site-verification", content: "3nhKJ0UAlbCX68y4jvxa76pHbSTj8RR2-GePZxRm7YQ" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Inter:wght@400;500;600;700&display=swap",
      },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              "@id": "https://dunestats.cc/#organization",
              name: "Strategy Arena",
              url: "https://dunestats.cc",
              description: "Community running competitive Dune Imperium tournaments, ELO ratings and leaderboards.",
              sameAs: [
                "https://www.instagram.com/strategycommunity/",
                "https://www.facebook.com/StrategyArena/",
                "https://discord.gg/XuvUmtcSDQ",
              ],
            },
            {
              "@type": "WebSite",
              "@id": "https://dunestats.cc/#website",
              name: "Strategy Arena",
              url: "https://dunestats.cc",
              description: "Dune Imperium tournaments, stats and leaderboards all in one place.",
              publisher: { "@id": "https://dunestats.cc/#organization" },
            },
          ],
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: (props) => <ErrorComponent error={props.error as Error} reset={props.reset} />,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useSpDailyCheckin();
  usePresenceHeartbeat();
  useSpReferralRedeem();



  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Footer />
      <FloatingBubbles />
      <LfgAlertListener />
      <OverdueLeaguePrompt />
      <LeagueVoidPrompt />
      <MergeSuggestion />
      <Toaster />
    </QueryClientProvider>
  );
}
