import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Navbar } from "@/components/Navbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { supabase } from "@/integrations/supabase/client";
import { completeAccountMerge, previewAccountMerge, startAccountMerge } from "@/lib/account-merge.functions";
import {
  MERGE_PATH, MERGE_STORAGE_KEY, mergeStep, providerLabel, readPendingMerge,
  type LinkableProvider, type MergeAccountSummary, type PendingMerge,
} from "@/lib/account-merge";
import { toast } from "sonner";
import { ArrowRight, Combine, TriangleAlert } from "lucide-react";

export const Route = createFileRoute("/merge-account")({
  head: () => ({
    meta: [
      { title: "Merge accounts · Dune Stats" },
      { name: "description", content: "Combine two Dune Stats sign-ins into one account." },
      { property: "og:title", content: "Merge accounts · Dune Stats" },
      { property: "og:description", content: "Combine two Dune Stats sign-ins into one account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MergeAccount,
});

type Done = { loginClosed: boolean; reconnect: LinkableProvider[]; closedHadPassword: boolean; closedEmail: string | null };

function AccountCard({ title, tone, account }: { title: string; tone: "keep" | "close"; account: MergeAccountSummary }) {
  return (
    <Card className={`p-4 min-w-0 ${tone === "keep" ? "border-teal/50" : "border-destructive/40"} bg-card/70`}>
      <div className={`text-xs font-semibold uppercase tracking-wide mb-2 ${tone === "keep" ? "text-teal" : "text-destructive"}`}>{title}</div>
      <div className="font-medium break-all">{account.email ?? account.username ?? "Account"}</div>
      <dl className="mt-3 space-y-2 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Signs in with</dt>
          <dd>{account.providers.length ? account.providers.map(providerLabel).join(", ") : "Unknown"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Claimed in-game names</dt>
          <dd className="break-words">{account.names.length ? account.names.join(", ") : "None"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Lifetime Strategy Points</dt>
          <dd className="font-mono">{account.lifetimeSp.toLocaleString()}</dd>
        </div>
      </dl>
    </Card>
  );
}

function MergeAccount() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const start = useServerFn(startAccountMerge);
  const preview = useServerFn(previewAccountMerge);
  const complete = useServerFn(completeAccountMerge);
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [pending, setPending] = useState<PendingMerge | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPending(readPendingMerge(window.localStorage.getItem(MERGE_STORAGE_KEY), Date.now()));
    void supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
  }, []);

  const step = mergeStep(userId ?? null, pending);
  const token = pending?.token ?? "";
  const details = useQuery({
    queryKey: ["merge-preview", userId, token],
    queryFn: () => preview({ data: { token } }),
    enabled: !done && userId != null && step === "confirm",
    staleTime: 0,
    retry: false,
  });

  const forget = () => {
    window.localStorage.removeItem(MERGE_STORAGE_KEY);
    setPending(null);
    setUnderstood(false);
  };

  const signOutToOther = async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { next: MERGE_PATH }, replace: true });
  };

  /** Remembers the account signed in right now, then asks for the other sign-in. */
  const begin = async () => {
    if (!userId) return;
    setBusy(true);
    try {
      const proof = await start();
      window.localStorage.setItem(MERGE_STORAGE_KEY, JSON.stringify({ token: proof.token, userId, expiresAt: proof.expiresAt }));
      await signOutToOther();
    } catch {
      toast.error("Could not start the merge. Please try again.");
      setBusy(false);
    }
  };

  const merge = async () => {
    if (!understood || !token) return;
    setBusy(true);
    try {
      const result = await complete({ data: { token, confirmed: true } });
      if (result.loginClosed) window.localStorage.removeItem(MERGE_STORAGE_KEY);
      setDone(result);
      void queryClient.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not merge the accounts.");
    } finally {
      setBusy(false);
    }
  };

  const reconnect = async (provider: LinkableProvider) => {
    const { error } = await supabase.auth.linkIdentity({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback?next=/profile` },
    });
    if (error) toast.error(`Could not connect ${providerLabel(provider)}. You can try again from your profile.`);
  };

  const ready = details.data?.status === "ready" ? details.data : null;

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="container mx-auto px-4 py-10 max-w-2xl">
        <div className="flex items-center gap-3 mb-2">
          <Combine className="size-7 text-sand shrink-0" />
          <h1 className="font-display text-3xl">Merge accounts</h1>
        </div>
        <p className="text-muted-foreground mb-6">
          Signed up twice, for example once with email and once with Discord? Combine both into one account so every sign-in shows the same names, Strategy Points and history.
        </p>

        {userId === undefined ? null : done ? (
          <Card className="p-6 border-teal/50 bg-card/70 space-y-4">
            <h2 className="font-display text-xl">Your accounts are merged</h2>
            <p className="text-sm text-muted-foreground">
              Everything from the other account now belongs to the account you are signed in to.
            </p>
            {!done.loginClosed && (
              <p className="text-sm text-destructive">
                Your records moved, but the old sign-in could not be closed. Press the button below to try again.
              </p>
            )}
            {done.reconnect.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm">One last step: connect your other sign-in so it opens this account too.</p>
                <div className="flex flex-wrap gap-2">
                  {done.reconnect.map((p) => (
                    <Button key={p} onClick={() => reconnect(p)}>Connect {providerLabel(p)}</Button>
                  ))}
                </div>
              </div>
            )}
            {done.loginClosed && done.closedHadPassword && (
              <p className="text-sm text-muted-foreground">
                The password sign-in for {done.closedEmail ?? "the closed account"} no longer works. You can set a password for this account on your profile.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {!done.loginClosed && <Button onClick={merge} disabled={busy}>Try closing it again</Button>}
              <Button asChild variant="outline"><Link to="/profile">Go to my profile</Link></Button>
            </div>
          </Card>
        ) : step === "start" ? (
          <Card className="p-6 border-border/60 bg-card/70 space-y-4">
            <h2 className="font-display text-xl">How it works</h2>
            <ol className="list-decimal pl-5 space-y-2 text-sm text-muted-foreground">
              <li>Start here while signed in to one of your two accounts.</li>
              <li>Sign in with your other account, to prove both are yours.</li>
              <li>Check what will be combined and confirm.</li>
            </ol>
            <p className="text-sm text-muted-foreground">
              The account you sign in to in step 2 is the one you keep. If one account has a password, sign in to that one in step 2.
            </p>
            {userId ? (
              <Button onClick={begin} disabled={busy}>
                {busy ? "One moment…" : "Sign in with my other account"} <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button asChild><Link to="/auth" search={{ next: MERGE_PATH }}>Sign in to start</Link></Button>
            )}
          </Card>
        ) : step === "sign-in" ? (
          <Card className="p-6 border-border/60 bg-card/70 space-y-4">
            <h2 className="font-display text-xl">Now sign in with your other account</h2>
            <p className="text-sm text-muted-foreground">Use the sign-in you have not used yet. That account is the one you keep.</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild><Link to="/auth" search={{ next: MERGE_PATH }}>Sign in</Link></Button>
              <Button variant="ghost" onClick={forget}>Cancel</Button>
            </div>
          </Card>
        ) : step === "same-account" || details.data?.status === "same" ? (
          <Card className="p-6 border-border/60 bg-card/70 space-y-4">
            <h2 className="font-display text-xl">That is the same account</h2>
            <p className="text-sm text-muted-foreground">
              You signed back in to the account you started from. Sign out and use your other sign-in instead.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={signOutToOther}>Sign out and try the other one</Button>
              <Button variant="ghost" onClick={forget}>Cancel</Button>
            </div>
          </Card>
        ) : details.isPending ? (
          <Card className="p-6 border-border/60 bg-card/70 text-sm text-muted-foreground">Checking both accounts…</Card>
        ) : !ready ? (
          <Card className="p-6 border-border/60 bg-card/70 space-y-4">
            <h2 className="font-display text-xl">This merge request expired</h2>
            <p className="text-sm text-muted-foreground">
              {details.isError ? "The accounts could not be checked." : "It was started more than 20 minutes ago."} Nothing was changed. Please start again.
            </p>
            <Button onClick={forget}>Start again</Button>
          </Card>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <AccountCard title="You keep (signed in now)" tone="keep" account={ready.keep} />
              <AccountCard title="Will be closed" tone="close" account={ready.close} />
            </div>

            {ready.blocker ? (
              <Card className="p-4 border-destructive/40 bg-card/70 flex gap-3 text-sm">
                <TriangleAlert className="size-5 text-destructive shrink-0" />
                <span>{ready.blocker}</span>
              </Card>
            ) : ready.keepOther ? (
              <Card className="p-4 border-sand/50 bg-card/70 flex gap-3 text-sm">
                <TriangleAlert className="size-5 text-sand shrink-0" />
                <span>
                  The account being closed signs in with a password, and a password cannot be moved. To keep that password, keep the other account instead.
                </span>
              </Card>
            ) : null}

            <Card className="p-5 border-border/60 bg-card/70 space-y-4">
              <p className="text-sm text-muted-foreground">
                Claimed names, Strategy Points, tournament registrations, lobby seats and uploaded matches move to the account you keep. The other sign-in is then closed
                {ready.close.providers.some((p) => p === "discord" || p === "google")
                  ? ", and you can connect it to the kept account straight after."
                  : "."}{" "}
                This cannot be undone.
              </p>
              {!ready.blocker && (
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox className="mt-0.5" checked={understood} onCheckedChange={(v) => setUnderstood(v === true)} />
                  <span>Both accounts are mine and I want to close the second one.</span>
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                {!ready.blocker && (
                  <Button onClick={merge} disabled={busy || !understood}>{busy ? "Merging…" : "Merge accounts"}</Button>
                )}
                <Button variant="outline" onClick={begin} disabled={busy}>Keep the other account instead</Button>
                <Button variant="ghost" onClick={forget} disabled={busy}>Cancel</Button>
              </div>
              <p className="text-xs text-muted-foreground">
                "Keep the other account instead" signs you out, then asks you to sign in to the account shown on the right.
              </p>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
