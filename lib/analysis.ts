import { Chess } from "chess.js";
import type { Move } from "chess.js";
import { MATE_SCORE, PIECE_VALUES } from "@/lib/constants";
import type { Color, MoveClass, MoveResult, PositionEval } from "@/types/chess";

export function mateToCp(mate: number): number {
  return mate > 0 ? MATE_SCORE - mate : -MATE_SCORE - mate;
}

/** Probabilité de gain des Blancs (0-100), formule utilisée par Lichess. */
export function winPercent(cp: number): number {
  const c = Math.max(-1000, Math.min(1000, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * c)) - 1);
}

export function accuracyFromDelta(delta: number): number {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * delta) - 3.1669));
}

export function formatEval(ev: PositionEval | null | undefined): string {
  if (!ev) return "…";
  if (ev.mate !== null) {
    if (ev.mate === 0) return ev.cp > 0 ? "1-0" : "0-1";
    return `${ev.mate > 0 ? "+" : "-"}M${Math.abs(ev.mate)}`;
  }
  const v = ev.cp / 100;
  return `${v > 0 ? "+" : ""}${v.toFixed(2)}`;
}

function playUci(game: Chess, uci: string): Move | null {
  try {
    return game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] ?? "q" });
  } catch {
    return null;
  }
}

export function uciToSan(fen: string, uci: string | null): string | null {
  if (!uci) return null;
  const mv = playUci(new Chess(fen), uci);
  return mv ? mv.san : uci;
}

export function pvToSan(fen: string, pv: string[], max = 6): string[] {
  const game = new Chess(fen);
  const out: string[] = [];
  for (const uci of pv.slice(0, max)) {
    const mv = playUci(game, uci);
    if (!mv) break;
    out.push(mv.san);
  }
  return out;
}

/** Positions terminales (mat, pat, nulle) : pas besoin du moteur. */
export function terminalEval(fen: string): PositionEval | null {
  const game = new Chess(fen);
  const base = { best: null, bestSan: null, pv: [], pvSan: [], secondCp: null, final: true };
  if (game.isCheckmate()) {
    return { ...base, cp: game.turn() === "w" ? -MATE_SCORE : MATE_SCORE, mate: 0 };
  }
  if (game.isDraw() || game.isStalemate()) return { ...base, cp: 0, mate: null };
  return null;
}

/** Matériel des Blancs moins celui des Noirs, en points (pion = 1). */
export function materialBalance(fen: string): number {
  let total = 0;
  for (const ch of fen.split(" ")[0]) {
    const value = PIECE_VALUES[ch.toLowerCase()];
    if (value) total += ch === ch.toLowerCase() ? -value : value;
  }
  return total;
}

/** Gain (ou perte) de matériel pour `color` au bout des premiers coups de la variante. */
export function materialSwing(fen: string, pv: string[], color: Color, plies = 5): number {
  const game = new Chess(fen);
  const start = materialBalance(fen);
  for (const uci of pv.slice(0, plies)) {
    if (!playUci(game, uci)) break;
  }
  const diff = materialBalance(game.fen()) - start;
  return color === "w" ? diff : -diff;
}

/** Captures légales de la pièce qui vient d'être jouée, et valeur du plus petit attaquant. */
export function capturesOnMovedPiece(move: Move): { hanging: boolean; attacked: boolean } {
  const game = new Chess(move.after);
  const captures = game.moves({ verbose: true }).filter((m) => m.to === move.to);
  if (!captures.length) return { hanging: false, attacked: false };
  const value = PIECE_VALUES[move.promotion ?? move.piece];
  const defended = game.attackers(move.to, move.color).length > 0;
  const smallest = Math.min(...captures.map((m) => (m.piece === "k" ? 100 : PIECE_VALUES[m.piece])));
  return { attacked: true, hanging: !defended || smallest < value };
}

/** Vrai si le coup offre une pièce (au moins deux points nets) à l'adversaire. */
export function isSacrifice(move: Move): boolean {
  const piece = move.promotion ?? move.piece;
  if (piece === "p" || piece === "k") return false;
  const offered = PIECE_VALUES[piece] - (move.captured ? PIECE_VALUES[move.captured] : 0);
  return offered >= 2 && capturesOnMovedPiece(move).hanging;
}

interface ClassifyContext {
  move: Move;
  before: PositionEval;
  after: PositionEval;
  /** Coup précédent (celui de l'adversaire) et sa classification, s'ils existent. */
  prevMove: Move | null;
  prevResult: MoveResult | null;
  isBook: boolean;
}

export function classifyMove({ move, before, after, prevMove, prevResult, isBook }: ClassifyContext): MoveResult {
  const isWhite = move.color === "w";
  const forMover = (cp: number) => (isWhite ? winPercent(cp) : 100 - winPercent(cp));
  const moverBefore = forMover(before.cp);
  const moverAfter = forMover(after.cp);
  const delta = Math.max(0, moverBefore - moverAfter);
  const uci = move.from + move.to + (move.promotion ?? "");
  const legalMoves = new Chess(move.before).moves().length;
  const isBest = before.best === uci || after.mate === 0;
  const matesForMover = after.mate !== null && (after.mate === 0 || after.mate > 0 === isWhite);
  const isRecapture = !!move.captured && !!prevMove?.captured && prevMove.to === move.to;
  // Seul bon coup : le deuxième choix du moteur fait nettement baisser les chances de gain.
  const onlyGoodMove = before.secondCp !== null && moverBefore - forMover(before.secondCp) >= 12;
  const opponentErred = !!prevResult && prevResult.color !== move.color && prevResult.delta >= 10;

  let cls: MoveClass;
  if (isBook) cls = "book";
  else if (legalMoves === 1) cls = "forced";
  else if ((isBest || delta < 2) && isSacrifice(move) && moverAfter >= 50 && (moverBefore < 97 || matesForMover)) cls = "brilliant";
  else if (isBest && onlyGoodMove && !isRecapture) cls = "great";
  else if (isBest) cls = "best";
  else if (delta < 2) cls = "excellent";
  else if (delta < 5) cls = "good";
  else if (delta < 10) cls = "inaccuracy";
  else if (opponentErred && moverAfter >= 40) cls = "miss";
  else if (delta < 20) cls = "mistake";
  else cls = "blunder";

  return { cls, delta, accuracy: accuracyFromDelta(delta), color: move.color as Color };
}

export function playerAccuracy(results: (MoveResult | null)[], color: Color): number | null {
  const own = results.filter((r): r is MoveResult => r !== null && r.color === color);
  if (!own.length) return null;
  return own.reduce((sum, r) => sum + r.accuracy, 0) / own.length;
}
