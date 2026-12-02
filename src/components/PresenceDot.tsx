import { presenceOf } from "@/lib/presence";

const COLORS = { online: "bg-emerald-500", recent: "bg-amber-400", offline: "bg-muted-foreground/40", unknown: "bg-muted-foreground/25" };

export function PresenceDot({ lastSeen, withLabel = false }: { lastSeen: string | null | undefined; withLabel?: boolean }) {
  const p = presenceOf(lastSeen);
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground" title={p.label} aria-label={p.label}>
      <span className={`inline-block size-2 rounded-full ${COLORS[p.kind]} ${p.kind === "online" ? "ring-2 ring-emerald-500/30" : ""}`} />
      {withLabel && <span>{p.label}</span>}
    </span>
  );
}
