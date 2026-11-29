import { winPercent } from "@/lib/analysis";
import type { Color, PositionEval } from "@/types/chess";

/**
 * Précision d'un coup (0-100) à partir des chances de gain du joueur avant et après le coup.
 * Formule de Lichess, avec son « bonus d'incertitude » de 1 point.
 */
export function moveAccuracy(winBefore: number, winAfter: number): number {
  if (winAfter >= winBefore) return 100;
  const raw = 103.1668100711649 * Math.exp(-0.04354415386753951 * (winBefore - winAfter)) - 3.166924740191411;
  return Math.max(0, Math.min(100, raw + 1));
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

function stdDev(values: number[]): number {
  const mean = values.reduce((s, v) => s + v, 0) / values.length;
  return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length);
}

export interface PlayerStats {
  /** Précision de la partie (0-100). */
  accuracy: number;
  /** Nombre de coups du joueur pris en compte. */
  moves: number;
}

/**
 * Précision de partie de chaque camp, selon la méthode de Lichess :
 * moyenne des précisions des coups pondérée par la volatilité de la position (écart-type des chances de gain
 * sur une fenêtre glissante : une erreur dans une position tendue compte plus), puis moyenne avec la moyenne
 * harmonique (qui punit fortement les grosses gaffes).
 *
 * `evals` : évaluations de la ligne principale, position de départ comprise. Le calcul s'arrête à la première
 * position pas encore analysée.
 */
export function gameAccuracy(evals: (PositionEval | null)[], startColor: Color = "w"): Record<Color, PlayerStats | null> {
  const known: number[] = [];
  for (const ev of evals) {
    if (!ev) break;
    known.push(winPercent(ev.cp));
  }
  const empty = { w: null, b: null };
  if (known.length < 2) return empty;

  // Une fenêtre par coup : les premières reprennent la toute première fenêtre (comme Lichess).
  const size = clamp(Math.floor(known.length / 10), 2, 8);
  const windows: number[][] = [];
  const first = known.slice(0, size);
  for (let i = 0; i < Math.min(size - 2, known.length - 1); i++) windows.push(first);
  for (let i = 0; i + size <= known.length && windows.length < known.length - 1; i++) windows.push(known.slice(i, i + size));
  while (windows.length < known.length - 1) windows.push(first);
  const weights = windows.map((w) => clamp(stdDev(w), 0.5, 12));

  const perColor: Record<Color, { acc: number; weight: number }[]> = { w: [], b: [] };
  for (let i = 0; i < known.length - 1; i++) {
    const color: Color = (i % 2 === 0) === (startColor === "w") ? "w" : "b";
    // Chances de gain du point de vue du joueur qui joue le coup.
    const before = color === "w" ? known[i] : 100 - known[i];
    const after = color === "w" ? known[i + 1] : 100 - known[i + 1];
    perColor[color].push({ acc: moveAccuracy(before, after), weight: weights[i] });
  }

  const summarise = (list: { acc: number; weight: number }[]): PlayerStats | null => {
    if (!list.length) return null;
    const weighted = list.reduce((s, m) => s + m.acc * m.weight, 0) / list.reduce((s, m) => s + m.weight, 0);
    // Moyenne harmonique ; une précision nulle la ramène à 0.
    const harmonic = list.some((m) => m.acc <= 0) ? 0 : list.length / list.reduce((s, m) => s + 1 / m.acc, 0);
    return { accuracy: (weighted + harmonic) / 2, moves: list.length };
  };
  return { w: summarise(perColor.w), b: summarise(perColor.b) };
}

/**
 * Correspondance indicative précision → Elo, à partir des précisions moyennes observées par niveau
 * avec la formule de Lichess. Ce n'est qu'un ordre de grandeur : une seule partie dépend beaucoup
 * de l'adversaire et du type de position.
 */
const ACCURACY_TO_ELO: [accuracy: number, elo: number][] = [
  // Bas de l'échelle recalé sur une partie chess.com réelle (précision 45,5 → 100 ; 65,8 → 600).
  [45, 100],
  [55, 300],
  [66, 600],
  [72, 900],
  [78, 1200],
  [83, 1500],
  [87, 1800],
  [90, 2100],
  [93, 2400],
  [96, 2700],
  [98.5, 3000],
  [100, 3200],
];

/** En dessous de ce nombre de coups joués, l'estimation n'a guère de sens. */
export const MIN_MOVES_FOR_ELO = 10;

/** Elo estimé d'un joueur pour cette partie (arrondi à 50), ou null si la partie est trop courte. */
export function estimateElo(stats: PlayerStats | null): number | null {
  if (!stats || stats.moves < MIN_MOVES_FOR_ELO) return null;
  const a = clamp(stats.accuracy, ACCURACY_TO_ELO[0][0], 100);
  for (let i = 1; i < ACCURACY_TO_ELO.length; i++) {
    const [a1, e1] = ACCURACY_TO_ELO[i];
    if (a <= a1) {
      const [a0, e0] = ACCURACY_TO_ELO[i - 1];
      const elo = e0 + ((a - a0) / (a1 - a0)) * (e1 - e0);
      return Math.round(elo / 50) * 50;
    }
  }
  return ACCURACY_TO_ELO[ACCURACY_TO_ELO.length - 1][1];
}
