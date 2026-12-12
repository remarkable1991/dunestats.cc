import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2, Pencil, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FormatImage } from "@/components/FormatImage";
import { formatStatusText } from "@/components/LeagueFormatSummary";
import { supabase } from "@/integrations/supabase/client";
import { useRoles } from "@/hooks/use-roles";
import { uploadToR2 } from "@/lib/storage-r2";
import { formatImageSlug, formatImageUrl, FORMAT_IMAGE_FOLDER } from "@/lib/format-image";
import { formatUtcDay, leagueFormatInfos, leagueFormatLeaders, leagueFormatProblems, type LeagueFormatRow } from "@/lib/league-formats";
import { statsFormats } from "@/lib/stats-formats";
import { saveLeagueFormat } from "@/lib/league-format-admin.functions";

export const Route = createFileRoute("/admin/formats")({
  head: () => ({
    meta: [
      { title: "League formats — Strategy Arena Admin" },
      { name: "description", content: "Add and edit League formats, their dates and format images." },
      { property: "og:title", content: "League formats — Strategy Arena Admin" },
      { property: "og:description", content: "Add and edit League formats, their dates and format images." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminFormats,
});

type Draft = {
  id: number | null;
  name: string;
  board_type: "Uprising" | "Base game";
  expansions: string;
  modules: string;
  mode: string;
  start: string;
  end: string;
  url: string;
};

const WEEK = 7 * 86_400_000;
/** datetime-local value that always means UTC, so every admin sees and enters the same time. */
const toInput = (iso: string) => new Date(iso).toISOString().slice(0, 16);
const fromInput = (value: string) => {
  const ms = Date.parse(`${value}:00Z`);
  return Number.isNaN(ms) ? "" : new Date(ms).toISOString();
};
const splitList = (text: string) => [...new Set(text.split(",").map((item) => item.trim()).filter(Boolean))];

function draftOf(row: LeagueFormatRow): Draft {
  return {
    id: row.id,
    name: row.name,
    board_type: row.board_type.trim().toLowerCase() === "uprising" ? "Uprising" : "Base game",
    expansions: (row.expansions ?? []).join(", "),
    modules: (row.modules ?? []).join(", "),
    mode: row.mode ?? "",
    start: toInput(row.start_date),
    end: toInput(row.end_date),
    url: row.url ?? "",
  };
}

/** The next format starts where the last one ends and copies its settings as a starting point. */
function nextDraft(rows: readonly LeagueFormatRow[]): Draft {
  const last = [...rows].sort((a, b) => b.end_date.localeCompare(a.end_date))[0];
  const startMs = last ? Date.parse(last.end_date) : Date.now();
  const numbered = last?.name.match(/^(.*\b(?:Part|Format)\s+)(\d+)\s*$/i);
  return {
    id: null,
    name: numbered ? `${numbered[1]}${Number(numbered[2]) + 1}` : "",
    board_type: last && last.board_type.trim().toLowerCase() !== "uprising" ? "Base game" : "Uprising",
    expansions: (last?.expansions ?? []).join(", "),
    modules: (last?.modules ?? []).join(", "),
    mode: last?.mode ?? "",
    start: toInput(new Date(startMs).toISOString()),
    end: toInput(new Date(startMs + 3 * WEEK).toISOString()),
    url: "",
  };
}

function rowOf(draft: Draft): LeagueFormatRow {
  return {
    id: draft.id ?? 0,
    name: draft.name.trim(),
    board_type: draft.board_type,
    expansions: splitList(draft.expansions),
    modules: splitList(draft.modules),
    mode: draft.mode.trim() || null,
    start_date: fromInput(draft.start),
    end_date: fromInput(draft.end),
    url: draft.url.trim() || null,
  };
}

function AdminFormats() {
  const roles = useRoles();
  const save = useServerFn(saveLeagueFormat);
  const [rows, setRows] = useState<LeagueFormatRow[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const allowed = roles.isAdmin || roles.isLfgAdmin;

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("league_presets")
      .select("id,name,board_type,expansions,modules,mode,start_date,end_date,url").order("start_date", { ascending: false });
    setLoadError(!!error);
    if (!error) setRows((data ?? []) as LeagueFormatRow[]);
  }, []);
  useEffect(() => { setNow(Date.now()); void load(); }, [load]);

  const infos = useMemo(() => leagueFormatInfos(rows, [], now).reverse(), [rows, now]);

  const submit = async () => {
    if (!draft) return;
    const row = rowOf(draft);
    setBusy(true);
    try {
      await save({ data: { ...row, id: draft.id, expansions: row.expansions ?? [], modules: row.modules ?? [], board_type: draft.board_type } });
      toast.success(draft.id === null ? "Format added" : "Format saved");
      setDraft(null);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The format could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  if (roles.loading) return <Shell><p className="text-sm text-muted-foreground">Loading…</p></Shell>;
  if (!allowed) {
    return (
      <Shell>
        <Card className="border-sand/40 p-6">
          <h1 className="font-display text-2xl">Admins only</h1>
          <p className="mt-2 text-sm text-muted-foreground">You need the admin or LFG admin role to manage League formats.</p>
        </Card>
      </Shell>
    );
  }

  return (
    <Shell>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-3xl">Manage League formats</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            A League game uses the format that is active at the moment it starts. All times are in UTC.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="ghost" size="sm"><Link to="/formats"><ArrowLeft className="size-4" /> Public format page</Link></Button>
          <Button size="sm" onClick={() => setDraft(nextDraft(rows))}><Plus className="size-4" /> Add next format</Button>
        </div>
      </header>

      {draft && <Editor draft={draft} setDraft={setDraft} rows={rows} busy={busy} onSave={submit} />}

      {loadError && <p className="text-sm text-destructive">The formats could not be loaded. Reload to try again.</p>}
      <section className="space-y-3" aria-label="All formats">
        {infos.map((info) => {
          const row = rows.find((item) => item.id === info.id);
          return (
            <Card key={info.id} className="border-border/60 p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg">{info.name}</span>
                    <Badge variant={info.status === "active" ? "default" : "secondary"}>{formatStatusText(info)}</Badge>
                    {!info.url && <Badge variant="outline" className="border-amber-500/60 text-amber-400">No format image</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{info.board}{info.extras.length ? ` + ${info.extras.join(", ")}` : ""}</p>
                  <p className="text-xs text-muted-foreground">{formatUtcDay(info.start)} → {formatUtcDay(info.end)}</p>
                  {info.url && <div className="mt-2"><FormatImage url={info.url} label={`${info.name} format`} /></div>}
                </div>
                {row && <Button variant="outline" size="sm" className="shrink-0" onClick={() => setDraft(draftOf(row))}><Pencil className="size-4" /> Edit</Button>}
              </div>
            </Card>
          );
        })}
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <Navbar />
      <main className="container mx-auto max-w-4xl space-y-6 px-4 py-8">{children}</main>
    </div>
  );
}

function Editor({ draft, setDraft, rows, busy, onSave }: {
  draft: Draft; setDraft: (draft: Draft | null) => void; rows: LeagueFormatRow[]; busy: boolean; onSave: () => void;
}) {
  const [uploading, setUploading] = useState(false);
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft({ ...draft, [key]: value });
  const row = rowOf(draft);
  const problems = leagueFormatProblems({ ...row, id: draft.id }, rows);
  const leaderCount = leagueFormatLeaders(row).reduce((sum, group) => sum + group.leaders.length, 0);
  const shortcut = statsFormats([row])[0]?.label ?? null;
  const knownExpansions = [...new Set(rows.flatMap((item) => item.expansions ?? []))];
  const chosen = splitList(draft.expansions);
  const toggleExpansion = (name: string) =>
    set("expansions", (chosen.includes(name) ? chosen.filter((item) => item !== name) : [...chosen, name]).join(", "));
  const extras = `${draft.expansions} ${draft.modules} ${draft.mode}`.toLowerCase();
  const slug = formatImageSlug({
    board: draft.board_type,
    ix: /rise of ix|\bix\b/.test(extras),
    immo: extras.includes("immo"),
    epic: extras.includes("epic"),
    baseLeaders: extras.includes("base leader"),
    choam: extras.includes("choam"),
  });

  const upload = async (file: File) => {
    setUploading(true);
    try {
      await uploadToR2("match-screenshots", `${FORMAT_IMAGE_FOLDER}/${slug}`, file.type || "image/png", file);
      // The version suffix makes browsers fetch the new picture when a file name is reused.
      set("url", `${formatImageUrl(slug)}?v=${Date.now()}`);
      toast.success("Image uploaded — save the format to use it");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Card className="space-y-4 border-sand/50 p-5">
      <h2 className="font-display text-xl">{draft.id === null ? "New format" : `Edit ${draft.name || "format"}`}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="fmt-name">Name</Label>
          <Input id="fmt-name" value={draft.name} placeholder="Season 1 Part 4" onChange={(e) => set("name", e.target.value)} />
          <p className="text-[11px] text-muted-foreground">
            {shortcut ? `Shown on Stats as “${shortcut}”.` : "Use the form “Season 1 Part 4” to get a Stats shortcut and season charts."}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fmt-board">Board</Label>
          <Select value={draft.board_type} onValueChange={(value) => set("board_type", value === "Uprising" ? "Uprising" : "Base game")}>
            <SelectTrigger id="fmt-board"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="Uprising">Uprising</SelectItem>
              <SelectItem value="Base game">Base game</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="fmt-exp">Expansions</Label>
          <Input id="fmt-exp" value={draft.expansions} placeholder="Rise of IX, Immortality to 11" onChange={(e) => set("expansions", e.target.value)} />
          <div className="flex flex-wrap items-center gap-1.5">
            {knownExpansions.map((name) => (
              <Button key={name} type="button" size="sm" variant={chosen.includes(name) ? "default" : "outline"} className="h-7 text-xs" onClick={() => toggleExpansion(name)}>{name}</Button>
            ))}
            <span className="text-[11px] text-muted-foreground">Separate with commas. {leaderCount} leaders in the pool.</span>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fmt-modules">Modules (optional)</Label>
          <Input id="fmt-modules" value={draft.modules} placeholder="CHOAM Module" onChange={(e) => set("modules", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fmt-mode">Extra rule (optional)</Label>
          <Input id="fmt-mode" value={draft.mode} onChange={(e) => set("mode", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fmt-start">Starts (UTC)</Label>
          <Input id="fmt-start" type="datetime-local" value={draft.start} onChange={(e) => set("start", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fmt-end">Ends (UTC)</Label>
          <Input id="fmt-end" type="datetime-local" value={draft.end} onChange={(e) => set("end", e.target.value)} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="fmt-img">Format image</Label>
        <p className="text-[11px] text-muted-foreground">
          File name for these settings: <code>{slug}</code>. Uploading replaces any image with that name, including one used by a tournament with the same settings.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Input id="fmt-img" className="min-w-60 flex-1" placeholder="https://…/mode/BaseIxImmo.png" value={draft.url} onChange={(e) => set("url", e.target.value)} />
          <Button size="sm" variant="secondary" type="button" disabled={uploading} asChild>
            <label className="cursor-pointer">
              {uploading ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />} {uploading ? "Uploading…" : "Upload image"}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ""; }} />
            </label>
          </Button>
          {draft.url && <Button size="sm" variant="ghost" type="button" onClick={() => set("url", "")}>Remove</Button>}
        </div>
        <FormatImage preview url={draft.url || null} label={`${draft.name || "League"} format`} />
      </div>

      {problems.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-sm text-destructive">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={onSave} disabled={busy || uploading || problems.length > 0}>{busy && <Loader2 className="size-4 animate-spin" />} {draft.id === null ? "Add format" : "Save format"}</Button>
        <Button variant="ghost" onClick={() => setDraft(null)} disabled={busy}>Cancel</Button>
      </div>
    </Card>
  );
}
