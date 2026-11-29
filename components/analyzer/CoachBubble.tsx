import type { Move } from "chess.js";
import type { ReactNode } from "react";
import { MoveBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { PieceImage } from "@/components/ui/PieceImage";
import { formatEval } from "@/lib/analysis";
import { BAD_CLASSES, MOVE_CLASSES } from "@/lib/constants";
import { explainMove } from "@/lib/explain";
import type { MoveResult, PositionEval } from "@/types/chess";

interface CoachBubbleProps {
  move: Move | null;
  prevMove: Move | null;
  result: MoveResult | null;
  evalBefore: PositionEval | null;
  evalNow: PositionEval | null;
  opening: string | null;
  /** Vrai si la partie est terminée dans la position affichée. */
  gameOver: string | null;
  showSuggestion: boolean;
  thinking: boolean;
  /** Revenir un coup en arrière pour essayer autre chose. */
  onRetry: () => void;
  /** Jouer le coup conseillé par le moteur à la place du coup joué. */
  onShowBest: () => void;
}

function EvalChip({ evaluation }: { evaluation: PositionEval | null }) {
  if (!evaluation) return null;
  const whiteAhead = evaluation.cp >= 0;
  return (
    <span
      className={`shrink-0 rounded-md px-2 py-1 font-mono text-sm font-bold ${
        whiteAhead ? "bg-eval-white text-eval-black" : "bg-eval-black text-eval-white"
      }`}
    >
      {formatEval(evaluation)}
    </span>
  );
}

/** Bulle de commentaire du coup affiché : classification, explication et coup conseillé. */
export function CoachBubble({
  move,
  prevMove,
  result,
  evalBefore,
  evalNow,
  opening,
  gameOver,
  showSuggestion,
  thinking,
  onRetry,
  onShowBest,
}: CoachBubbleProps) {
  let content: ReactNode;

  if (!move) {
    content = (
      <>
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold text-cream">Position de départ</p>
          <EvalChip evaluation={evalNow} />
        </div>
        <p className="mt-2 text-sm text-ink-soft">Joue un coup sur l’échiquier, ou importe une partie pour la revoir.</p>
      </>
    );
  } else if (!result || !evalBefore || !evalNow) {
    content = (
      <p className="text-sm text-ink-soft">
        <b className="text-cream">{move.san}</b> — {thinking ? "analyse de ce coup en cours…" : "ce coup n’a pas encore été analysé."}
      </p>
    );
  } else {
    const c = MOVE_CLASSES[result.cls];
    const isBad = BAD_CLASSES.includes(result.cls);
    const lines = explainMove({ move, result, before: evalBefore, after: evalNow, opening }, prevMove);
    content = (
      <>
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-semibold text-cream">
            <MoveBadge cls={result.cls} className="size-6" />
            <span>
              {move.san} <span style={{ color: c.color }}>{c.phrase}</span>
            </span>
          </p>
          <EvalChip evaluation={evalNow} />
        </div>
        <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-ink-soft">
          {lines.map((line) => (
            <li key={line} className={/^(Suite|Évaluation)/.test(line) ? "font-mono text-xs text-muted" : ""}>
              {line}
            </li>
          ))}
        </ul>
        {isBad && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={onRetry}>
              <Icon name="retry" className="size-4" />
              Réessayer
            </Button>
            {evalBefore.best && (
              <Button size="sm" onClick={onShowBest}>
                <Icon name="branch" className="size-4" />
                Jouer {evalBefore.bestSan}
              </Button>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex gap-3">
      <span className="hidden size-11 shrink-0 items-center justify-center rounded-full bg-surface-3 p-2 sm:flex" aria-hidden="true">
        <PieceImage type="n" color="w" className="size-full" />
      </span>
      <div className="min-w-0 flex-1 rounded-xl rounded-tl-sm bg-cream/5 p-4 ring-1 ring-line" aria-live="polite">
        {content}
        {gameOver ? (
          <p className="mt-3 border-t border-line pt-3 text-sm font-semibold text-gold">{gameOver}</p>
        ) : (
          showSuggestion &&
          evalNow?.bestSan && (
            <p className="mt-3 flex items-center gap-2 border-t border-line pt-3 text-sm text-ink-soft">
              <Icon name="hint" className="size-4 text-gold" />
              <span>
                Coup conseillé : <b className="text-gold">{evalNow.bestSan}</b>
                {evalNow.pvSan.length > 1 && (
                  <span className="ml-2 font-mono text-xs text-muted">{evalNow.pvSan.slice(1, 4).join(" ")}</span>
                )}
              </span>
            </p>
          )
        )}
      </div>
    </div>
  );
}
