import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, UserPen } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { renameMatchPlayer } from "@/lib/match-rename.functions";

type Suggestion = { display_name: string; games_played: number };

const key = (s: string) => s.trim().toLowerCase();

/** Main-admin tool: fix a wrong player name on this match and move its Elo, League rating and SP. */
export function RenameMatchPlayerDialog({
  gameId,
  players,
  onRenamed,
}: {
  gameId: string;
  players: string[];
  onRenamed: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [oldName, setOldName] = useState("");
  const [newName, setNewName] = useState("");
  const [saveAlias, setSaveAlias] = useState(true);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const rename = useServerFn(renameMatchPlayer);

  useEffect(() => {
    const term = newName.replace(/[%_,()]/g, "").trim();
    if (!open || term.length < 2) return setSuggestions([]);
    let cancelled = false;
    const t = setTimeout(() => {
      void supabase
        .from("player_ratings")
        .select("display_name, games_played")
        .eq("game_version", "overall")
        .ilike("display_name", `%${term}%`)
        .order("games_played", { ascending: false })
        .limit(6)
        .then(({ data }) => {
          if (!cancelled) setSuggestions((data ?? []) as Suggestion[]);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [newName, open]);

  const exact = suggestions.find((s) => key(s.display_name) === key(newName));
  const sameAsOld = oldName !== "" && newName.trim() === oldName.trim();
  const clash = players.some((p) => key(p) === key(newName) && key(p) !== key(oldName));
  const ready = oldName !== "" && newName.trim() !== "" && !sameAsOld && !clash;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const r = await rename({ data: { gameId, oldName, newName: newName.trim(), saveAlias } });
      toast.success(
        r.spelling_only
          ? `Spelling changed to ${r.new_name}.`
          : `${r.old_name} is now ${r.new_name}. Ratings${r.league_moved ? ", League rating" : ""}${r.sp_moved ? ` and ${r.sp_moved} SP` : ""} moved.`,
      );
      setOpen(false);
      onRenamed();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not rename the player");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setOldName("");
          setNewName("");
          setSaveAlias(true);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <UserPen className="size-4" /> Rename player
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">Rename a player in this match</DialogTitle>
          <DialogDescription>
            Use this when a name was misread. The rating change, League rating change and SP from this match move to the
            correct player exactly as recorded; they are not recalculated.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label htmlFor="rename-old" className="text-xs">Wrong name</Label>
            <select
              id="rename-old"
              value={oldName}
              onChange={(e) => setOldName(e.target.value)}
              className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            >
              <option value="">Choose a player…</option>
              {players.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="rename-new" className="text-xs">Correct name</Label>
            <Input
              id="rename-new"
              value={newName}
              maxLength={64}
              autoComplete="off"
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Start typing the in-game name"
              className="mt-1"
            />
            {suggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button
                    key={s.display_name}
                    type="button"
                    onClick={() => setNewName(s.display_name)}
                    className="rounded-full border border-border px-2.5 py-1 text-xs hover:bg-accent"
                  >
                    {s.display_name} <span className="text-muted-foreground">· {s.games_played} games</span>
                  </button>
                ))}
              </div>
            )}
            {clash ? (
              <p className="mt-2 text-xs text-destructive">That player is already in this match.</p>
            ) : newName.trim().length >= 2 && !sameAsOld ? (
              <p className="mt-2 text-xs text-muted-foreground">
                {exact
                  ? `Existing player with ${exact.games_played} games. This match will be added to their record.`
                  : "No player with exactly this name yet. A new player record will be created."}
              </p>
            ) : null}
          </div>

          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={saveAlias}
              onChange={(e) => setSaveAlias(e.target.checked)}
            />
            <span>Remember this spelling, so future uploads with the wrong name go to the correct player.</span>
          </label>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={() => void submit()} disabled={!ready || busy}>
              {busy && <Loader2 className="size-4 animate-spin" />} Rename and move stats
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
