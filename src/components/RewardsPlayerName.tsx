import { Link } from "@tanstack/react-router";
import { Trophy } from "lucide-react";
import { titleColor, titleName } from "@/lib/player-title";
import { isChampion, winCount, type ChampionMap } from "@/lib/champions";

/** Reward scores never replace lifetime SP as the source of player title colors. */
export function RewardsPlayerName({ playerKey, name, lifetimeSp, champions }: {
  playerKey: string; name: string; lifetimeSp: number | undefined; champions: ChampionMap;
}) {
  const champion = isChampion(champions, playerKey);
  const wins = winCount(champions, playerKey);
  return <Link to="/players/$key" params={{ key: playerKey }}
    className="inline-flex max-w-full items-center gap-1 font-medium hover:underline underline-offset-2"
    style={lifetimeSp == null ? undefined : { color: titleColor(lifetimeSp) }}
    title={lifetimeSp == null ? name : `${name} · ${titleName(lifetimeSp)} · Lifetime: ${lifetimeSp.toLocaleString()} SP`}>
    {champion && <Trophy className="size-3.5 shrink-0 text-sand" aria-label="Hall of Fame Champion">
      <title>{wins} tournament grand-final wins</title>
    </Trophy>}
    <span className="min-w-0 truncate">{name}</span>
  </Link>;
}