import type { Move } from "chess.js";
import { capturesOnMovedPiece, formatEval, materialSwing } from "@/lib/analysis";
import { BAD_CLASSES, PIECE_NAMES, PIECE_VALUES } from "@/lib/constants";
import type { MoveResult, PositionEval } from "@/types/chess";

interface ExplainContext {
  move: Move;
  result: MoveResult;
  before: PositionEval;
  after: PositionEval;
  opening: string | null;
}

const points = (n: number) => `${n} point${n > 1 ? "s" : ""}`;

/** Nombre de coups avant le mat pour le joueur `white`, ou null s'il ne mate pas. */
function mateFor(ev: PositionEval, white: boolean): number | null {
  if (ev.mate === null || ev.mate === 0) return null;
  return ev.mate > 0 === white ? Math.abs(ev.mate) : null;
}

/** Ce que fait concrètement le coup : capture, roque, promotion, développement… */
function describeAction(move: Move, prevMove: Move | null): string | null {
  const piece = PIECE_NAMES[move.piece];
  if (move.isKingsideCastle()) return "Le petit roque met le roi à l’abri et active la tour.";
  if (move.isQueensideCastle()) return "Le grand roque met le roi à l’abri et place la tour sur une colonne centrale.";
  if (move.promotion) {
    const captured = move.captured ? ` en capturant ${PIECE_NAMES[move.captured].a}` : "";
    return `Le pion arrive au bout de l’échiquier${captured} et devient ${PIECE_NAMES[move.promotion].a}.`;
  }
  if (move.isEnPassant()) return "Prise en passant : le pion capture le pion adverse qui venait d’avancer de deux cases.";
  if (move.captured) {
    const target = PIECE_NAMES[move.captured];
    if (prevMove?.captured && prevMove.to === move.to) return `${cap(piece.the)} reprend ${target.the} en ${move.to}.`;
    const gain = PIECE_VALUES[move.captured] - PIECE_VALUES[move.piece];
    return `${cap(piece.the)} capture ${target.a} en ${move.to}${gain >= 2 ? ", une pièce de plus grande valeur" : ""}.`;
  }
  const number = parseInt(move.before.split(" ")[5] ?? "1", 10);
  if (number <= 12) {
    const homeRank = move.color === "w" ? "1" : "8";
    if ((move.piece === "n" || move.piece === "b") && move.from[1] === homeRank) {
      return `${cap(piece.the)} se développe en ${move.to}.`;
    }
    if (move.piece === "p" && "de".includes(move.to[0]) && "45".includes(move.to[1])) {
      return "Le pion occupe le centre.";
    }
  }
  return null;
}

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Courtes phrases expliquant pourquoi le coup est bon ou mauvais. */
export function explainMove({ move, result, before, after, opening }: ExplainContext, prevMove: Move | null): string[] {
  const lines: string[] = [];
  const white = move.color === "w";
  const side = white ? "Les Blancs" : "Les Noirs";
  const opponent = white ? "les Noirs" : "les Blancs";
  const piece = PIECE_NAMES[move.promotion ?? move.piece];
  const isBad = BAD_CLASSES.includes(result.cls);

  if (after.mate === 0) return ["Le roi adverse est en échec et n’a plus aucune case de fuite."];

  if (result.cls === "book") {
    lines.push(`Coup de théorie${opening ? ` : ${opening}` : ""}. La position est connue et jouée depuis longtemps.`);
  }
  if (result.cls === "forced") lines.push("C’était le seul coup légal.");

  const action = describeAction(move, prevMove);
  if (action) lines.push(action);
  if (move.san.includes("+")) lines.push("Il donne échec et oblige l’adversaire à réagir.");

  if (!isBad) {
    const mate = mateFor(after, white);
    if (result.cls === "brilliant") {
      lines.push(
        `${side} offrent ${piece.the} : si ${opponent} acceptent le sacrifice, la suite leur est défavorable.`,
      );
    } else if (result.cls === "great") {
      lines.push("C’était le seul coup qui tenait la position : tous les autres faisaient nettement baisser l’évaluation.");
    } else if (result.cls === "best") {
      lines.push("C’est le premier choix du moteur.");
    } else if ((result.cls === "excellent" || result.cls === "good") && before.bestSan) {
      lines.push(`Le moteur préférait ${before.bestSan}, mais la différence est faible.`);
    }
    if (mate) lines.push(`Il mène à un mat forcé en ${mate}.`);
    else if (mateFor(after, !white)) lines.push(`Cela ne suffit pas à éviter le mat en ${mateFor(after, !white)}.`);
    else if (result.cls !== "book") {
      const gain = (move.captured ? PIECE_VALUES[move.captured] : 0) + materialSwing(move.after, after.pv, move.color);
      if (gain >= 2) lines.push(`D’après la suite calculée, ${white ? "les Blancs" : "les Noirs"} gagnent environ ${points(gain)} de matériel.`);
    }
    if (after.pvSan.length && result.cls !== "book") lines.push(`Suite attendue : ${after.pvSan.slice(0, 4).join(" ")}`);
  } else {
    if (result.cls === "miss") {
      lines.push(`${cap(opponent)} venaient de se tromper : il y avait une occasion à saisir.`);
    }
    const mateAgainst = mateFor(after, !white);
    const reply = after.pvSan[0];
    if (mateAgainst) {
      lines.push(`Ce coup permet un mat forcé en ${mateAgainst}${reply ? `, en commençant par ${reply}` : ""}.`);
    } else {
      const loss = -((move.captured ? PIECE_VALUES[move.captured] : 0) + materialSwing(move.after, after.pv, move.color));
      const { hanging } = capturesOnMovedPiece(move);
      if (hanging && reply?.includes("x")) {
        lines.push(`${cap(piece.the)} en ${move.to} est en prise : ${opponent} peuvent répondre ${reply}.`);
      } else if (loss >= 2 && reply) {
        lines.push(`Après ${reply}, ${opponent} gagnent environ ${points(loss)} de matériel.`);
      } else if (reply) {
        lines.push(`${cap(opponent)} peuvent répondre ${reply} et prendre l’avantage.`);
      }
    }

    if (before.bestSan) {
      const mate = mateFor(before, white);
      const gain = materialSwing(move.before, before.pv, move.color);
      let reason = "";
      if (mate) reason = `, qui menait à un mat en ${mate}`;
      else if (gain >= 2) reason = `, qui gagnait environ ${points(gain)} de matériel`;
      else if (before.bestSan.includes("+")) reason = ", qui donnait échec en gardant l’initiative";
      lines.push(`Mieux valait ${before.bestSan}${reason}.`);
      if (before.pvSan.length > 1) lines.push(`Suite : ${before.pvSan.slice(0, 5).join(" ")}`);
    }
  }

  const change = `Évaluation : ${formatEval(before)} → ${formatEval(after)}`;
  lines.push(result.delta >= 2 ? `${change} (−${result.delta.toFixed(1)} % de chances de gain).` : `${change}.`);
  return lines;
}
