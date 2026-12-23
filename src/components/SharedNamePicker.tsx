import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loadSharedNames } from "@/lib/shared-names-data";
import { sharedOwners } from "@/lib/shared-names";

/** Asks the uploader which player a shared in-game name belongs to. */
export function SharedNamePicker({ names, picked, onPick }: { names: string[]; picked: Record<number, string>; onPick: (rowIndex: number, name: string) => void }) {
  const { data: list = [] } = useQuery({ queryKey: ["shared-names"], queryFn: loadSharedNames, staleTime: 60_000 });
  const asks = names.flatMap((name, i) => {
    const chosen = picked[i];
    const base = chosen && chosen === name ? chosen : name;
    const owners = sharedOwners(base, list);
    const ownersOfPick = chosen && chosen === name ? list.filter((s) => s.displayName === chosen) : [];
    const group = owners.length ? owners : ownersOfPick.length ? list.filter((s) => s.nameKey === ownersOfPick[0]!.nameKey) : [];
    return group.length ? [{ i, name, group, done: chosen === name }] : [];
  });
  if (!asks.length) return null;
  return (
    <div className="mt-4 space-y-3">
      {asks.map(({ i, name, group, done }) => (
        <div key={i} className={`rounded border p-3 text-sm ${done ? "border-border/60 bg-background/40" : "border-primary/50 bg-primary/10"}`}>
          <p className="flex items-start gap-2">
            <Users className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>Several players use this in-game name. Who played in place {i + 1}{done ? "" : ` as “${name}”`}?</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {group.map((o) => (
              <Button key={o.playerKey} type="button" size="sm" variant={done && o.displayName === name ? "default" : "outline"} onClick={() => onPick(i, o.displayName)}>
                {o.displayName}
              </Button>
            ))}
          </div>
          {!done && <p className="mt-2 text-xs text-muted-foreground">Someone else? Type their own profile name in the player field instead.</p>}
        </div>
      ))}
    </div>
  );
}
