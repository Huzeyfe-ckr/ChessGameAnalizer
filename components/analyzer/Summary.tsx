import { MoveBadge } from "@/components/ui/Badge";
import { estimateElo, MIN_MOVES_FOR_ELO, type PlayerStats } from "@/lib/rating";
import { MOVE_CLASSES, MOVE_CLASS_ORDER } from "@/lib/constants";
import type { Color, MoveResult } from "@/types/chess";

const short = (name: string) => name.replace(/\s*\(.*\)$/, "");

interface SummaryProps {
  results: (MoveResult | null)[];
  stats: Record<Color, PlayerStats | null>;
  /** Vrai quand toute la ligne principale est analysée : l'Elo estimé n'est affiché qu'à ce moment-là. */
  complete: boolean;
  white: string;
  black: string;
}

export function Summary({ results, stats, complete, white, black }: SummaryProps) {
  const count = (color: "w" | "b", cls: string) => results.filter((r) => r?.color === color && r.cls === cls).length;
  const players = [
    { color: "w" as const, name: short(white), chip: "bg-eval-white text-eval-black" },
    { color: "b" as const, name: short(black), chip: "bg-eval-black text-eval-white ring-1 ring-line" },
  ].map((p) => ({ ...p, acc: stats[p.color]?.accuracy ?? null, elo: complete ? estimateElo(stats[p.color]) : null }));
  const shortGame = complete && (["w", "b"] as const).some((c) => (stats[c]?.moves ?? 0) < MIN_MOVES_FOR_ELO);

  return (
    <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-5">
      <p className="text-eyebrow font-semibold uppercase tracking-label text-muted">Précision</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {players.map((p) => (
          <div key={p.color} className="rounded-xl bg-surface-2 p-4 text-center">
            <p className="truncate text-sm text-ink-soft">{p.name}</p>
            <p className={`mx-auto mt-2 w-fit rounded-lg px-3 py-1 font-display text-3xl ${p.chip}`}>
              {p.acc !== null ? p.acc.toFixed(1) : "–"}
            </p>
            <p className="mt-3 text-eyebrow uppercase tracking-label text-muted">Elo estimé</p>
            <p className="mt-1 font-mono text-lg font-semibold text-cream">{p.elo !== null ? `≈ ${p.elo}` : "–"}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {complete
          ? shortGame
            ? `Partie trop courte pour estimer un Elo (moins de ${MIN_MOVES_FOR_ELO} coups par joueur).`
            : "Ordre de grandeur déduit de la précision sur cette seule partie : il varie beaucoup d’une partie à l’autre."
          : "L’Elo estimé s’affiche une fois toute la partie analysée."}
      </p>

      <div className="mt-6 grid grid-summary items-center gap-y-2 text-sm">
        {MOVE_CLASS_ORDER.map((cls) => (
          <div key={cls} className="contents">
            <span className="text-center font-mono text-base font-semibold" style={{ color: MOVE_CLASSES[cls].color }}>
              {count("w", cls)}
            </span>
            <span className="flex items-center justify-center gap-2 text-ink">
              <MoveBadge cls={cls} className="size-6" />
              {MOVE_CLASSES[cls].label}
            </span>
            <span className="text-center font-mono text-base font-semibold" style={{ color: MOVE_CLASSES[cls].color }}>
              {count("b", cls)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
