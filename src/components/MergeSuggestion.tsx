import { useEffect, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DEVICE_ACCOUNT_KEY, MERGE_HINT_DISMISS_KEY, discordLinkedPlayer, dismissMergeHint, mergeSuggestion, nextDeviceAccount,
  readDeviceAccount, readDismissals, type DeviceAccount, type MergeHintDismissals,
} from "@/lib/account-device";
import { MERGE_PATH } from "@/lib/account-merge";

const QUIET_PATHS = [MERGE_PATH, "/auth", "/reset-password", "/forgot-password"];

function store(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable: no reminder */ }
}
function load(key: string) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

type Identity = { provider: string; id?: string; identity_data?: Record<string, unknown> | null };

/** The Discord account id behind this sign-in, taken from the verified session and never from typed text. */
function discordIdOf(identities: Identity[] | undefined): string | null {
  const d = identities?.find((i) => i.provider === "discord");
  if (!d) return null;
  const id = d.identity_data?.["provider_id"] ?? d.identity_data?.["sub"] ?? d.id;
  return typeof id === "string" && /^\d{5,}$/.test(id) ? id : null;
}

/**
 * Suggests merging when the current account has no claimed name and either its Discord sign-in is
 * linked to a player another account claimed, or this browser was used by an account with a claimed name.
 */
export function MergeSuggestion() {
  const { pathname } = useLocation();
  const [userId, setUserId] = useState<string | null>(null);
  const [discordId, setDiscordId] = useState<string | null>(null);
  const [device, setDevice] = useState<DeviceAccount | null>(null);
  const [dismissals, setDismissals] = useState<MergeHintDismissals>({});
  const [now, setNow] = useState(0);

  useEffect(() => {
    setNow(Date.now());
    setDevice(readDeviceAccount(load(DEVICE_ACCOUNT_KEY), Date.now()));
    setDismissals(readDismissals(load(MERGE_HINT_DISMISS_KEY)));
    const apply = (user: { id: string; identities?: Identity[] } | null | undefined) => {
      setUserId(user?.id ?? null);
      setDiscordId(discordIdOf(user?.identities));
    };
    void supabase.auth.getSession().then(({ data }) => apply(data.session?.user));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => apply(s?.user));
    return () => sub.subscription.unsubscribe();
  }, []);

  const { data: claimedNames = null } = useQuery({
    queryKey: ["my-claimed-names", userId],
    enabled: !!userId,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("player_ratings").select("display_name,player_key").eq("claimed_by", userId!).order("games_played", { ascending: false });
      if (error) throw error; // an unreadable claim list must never look like "no claimed name"
      return [...new Set((data ?? []).map((r) => r.display_name || r.player_key).filter((n): n is string => !!n))];
    },
  });

  const unclaimed = !!claimedNames && claimedNames.length === 0;
  const { data: discordPlayer = null } = useQuery({
    queryKey: ["merge-discord-player", userId, discordId],
    enabled: !!userId && !!discordId && unclaimed,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data: maps, error } = await supabase.from("player_discord_map").select("player_key,display_name,claimed_by").eq("discord_user_id", discordId!);
      if (error) throw error;
      const keys = [...new Set((maps ?? []).map((m) => m.player_key).filter((k): k is string => !!k))];
      if (!keys.length) return discordLinkedPlayer(userId!, maps ?? [], []);
      const { data: ratings, error: e2 } = await supabase.from("player_ratings").select("player_key,display_name,claimed_by,games_played").in("player_key", keys).not("claimed_by", "is", null);
      if (e2) throw e2;
      return discordLinkedPlayer(userId!, maps ?? [], ratings ?? []);
    },
  });

  useEffect(() => {
    if (!userId || !claimedNames || !now) return;
    const next = nextDeviceAccount(device, userId, claimedNames, Date.now());
    if (next && (next.userId !== device?.userId || next.name !== device?.name)) {
      store(DEVICE_ACCOUNT_KEY, next);
      setDevice(next);
    }
  }, [userId, claimedNames, device, now]);

  const hint = now && !QUIET_PATHS.some((p) => pathname.startsWith(p)) ? mergeSuggestion({ userId, claimedNames, device, dismissals, now, discordPlayer }) : null;
  if (!hint || !userId) return null;
  const { name } = hint;

  const dismiss = (forever: boolean) => {
    const next = dismissMergeHint(dismissals, userId, Date.now(), forever);
    store(MERGE_HINT_DISMISS_KEY, next);
    setDismissals(next);
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) dismiss(false); }}>
      <DialogContent className="grid-cols-[minmax(0,1fr)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Users className="size-5 shrink-0" /> Do you have two accounts?</DialogTitle>
          <DialogDescription>
            {hint.source === "discord" ? (
              <>Your Discord sign-in is linked to <span className="font-semibold text-foreground break-words">{name}</span>, but that in-game name is claimed by a different account than the one you are using now.</>
            ) : (
              <>This browser was recently signed in as <span className="font-semibold text-foreground break-words">{name}</span>, but the account you are using now has no claimed in-game name.</>
            )}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          If both are yours, merge them to keep your games, ratings and SP together. You will be asked to sign in to the other account first; nothing is merged automatically.
        </p>
        <div className="flex min-w-0 flex-col gap-2">
          <Button asChild><Link to={MERGE_PATH} onClick={() => dismiss(false)}>Merge accounts</Link></Button>
          <Button variant="outline" onClick={() => dismiss(false)}>Not now</Button>
          <Button variant="ghost" className="h-auto whitespace-normal py-2" onClick={() => dismiss(true)}>{hint.source === "discord" ? "That's not my account — don't ask again on this device" : "That's not me — don't ask again on this device"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
