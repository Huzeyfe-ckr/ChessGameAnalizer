"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Chess } from "chess.js";
import type { Move, Square } from "chess.js";
import { MoveBadge } from "@/components/ui/Badge";
import { PieceImage } from "@/components/ui/PieceImage";
import { PIECE_NAMES } from "@/lib/constants";
import { themeVar } from "@/lib/theme";
import type { Color, MoveClass } from "@/types/chess";

const FILES = "abcdefgh";
const PROMOTIONS = ["q", "r", "b", "n"] as const;
/** Plateau en bois (cases dessinées dans l'image) : voir scripts/wood-board.py. */
const WOOD_URL = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/board/wood.svg`;
/** Distance (px) à partir de laquelle un appui devient un glisser-déposer. */
const DRAG_THRESHOLD = 6;

export interface MoveInput {
  from: string;
  to: string;
  promotion?: string;
}

interface BoardProps {
  fen: string;
  lastMove: Move | null;
  /** Classification du dernier coup, affichée sur sa case d'arrivée. */
  badge: MoveClass | null;
  /** Coup conseillé (notation UCI), dessiné par une flèche. */
  arrow: string | null;
  flipped: boolean;
  /** Appelé quand un coup légal est joué sur l'échiquier. */
  onMove: (move: MoveInput) => void;
  onIllegal?: () => void;
}

function squareCenter(square: string, flipped: boolean): [number, number] {
  let f = square.charCodeAt(0) - 97;
  let r = 8 - parseInt(square[1], 10);
  if (flipped) {
    f = 7 - f;
    r = 7 - r;
  }
  return [f * 12.5 + 6.25, r * 12.5 + 6.25];
}

/** Flèche du coup conseillé, dessinée en SVG par-dessus le plateau (repère 0-100). */
function SuggestionArrow({ move, flipped }: { move: string; flipped: boolean }) {
  const [x1, y1] = squareCenter(move.slice(0, 2), flipped);
  const [x2, y2] = squareCenter(move.slice(2, 4), flipped);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const ex = x2 - Math.cos(angle) * 3.4;
  const ey = y2 - Math.sin(angle) * 3.4;
  const color = themeVar("--color-arrow");

  return (
    <svg className="pointer-events-none absolute inset-0 z-20 size-full" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <marker id="best-arrow-head" markerWidth="3" markerHeight="3" refX="1.1" refY="1.5" orient="auto">
          <path d="M0,0 L3,1.5 L0,3 z" fill={color} />
        </marker>
      </defs>
      <line
        x1={x1}
        y1={y1}
        x2={ex}
        y2={ey}
        stroke={color}
        strokeOpacity={0.85}
        strokeWidth={2.4}
        strokeLinecap="round"
        markerEnd="url(#best-arrow-head)"
      />
    </svg>
  );
}

function Piece({ type, color, className = "" }: { type: string; color: Color; className?: string }) {
  return <PieceImage type={type} color={color} className={`piece-shadow size-full ${className}`} />;
}

function pieceLabel(type: string, color: Color): string {
  const feminine = type === "r" || type === "q";
  const colorName = color === "w" ? (feminine ? "blanche" : "blanc") : feminine ? "noire" : "noir";
  return `${PIECE_NAMES[type].name} ${colorName}`;
}

/**
 * Échiquier interactif : on joue en cliquant (case de départ puis case d'arrivée), en glissant la pièce,
 * ou au clavier (flèches pour se déplacer, Entrée pour choisir). Les coups légaux de la pièce choisie sont marqués.
 */
export function Board({ fen, lastMove, badge, arrow, flipped, onMove, onIllegal }: BoardProps) {
  const game = useMemo(() => new Chess(fen), [fen]);
  const board = useMemo(() => game.board(), [game]);
  const legal = useMemo(() => game.moves({ verbose: true }), [game]);
  const turn = game.turn();

  // La sélection et la promotion en attente ne valent que pour la position où elles ont été faites.
  const [selection, setSelection] = useState<{ fen: string; square: string } | null>(null);
  const [promotion, setPromotion] = useState<{ fen: string; from: string; to: string } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [cursor, setCursor] = useState("e2");
  const selected = selection?.fen === fen ? selection.square : null;
  const promo = promotion?.fen === fen ? promotion : null;

  const containerRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLSpanElement | null>(null);
  const dragRef = useRef<{ from: string; x: number; y: number; active: boolean; wasSelected: boolean } | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });

  const targets = useMemo(() => new Set(legal.filter((m) => m.from === selected).map((m) => m.to as string)), [legal, selected]);
  const movable = useMemo(() => new Set(legal.map((m) => m.from as string)), [legal]);
  const checkSquare = useMemo(() => {
    if (!game.inCheck()) return null;
    return board.flat().find((p) => p?.type === "k" && p.color === turn)?.square ?? null;
  }, [game, board, turn]);

  const squareAt = (x: number, y: number): string | null => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    let c = Math.floor(((x - rect.left) / rect.width) * 8);
    let r = Math.floor(((y - rect.top) / rect.height) * 8);
    if (c < 0 || c > 7 || r < 0 || r > 7) return null;
    if (flipped) {
      c = 7 - c;
      r = 7 - r;
    }
    return FILES[c] + (8 - r);
  };

  /** Tente le coup from → to. Renvoie false s'il est illégal. */
  const attempt = (from: string, to: string): boolean => {
    const options = legal.filter((m) => m.from === from && m.to === to);
    if (!options.length) return false;
    if (options[0].promotion) setPromotion({ fen, from, to });
    else {
      setSelection(null);
      onMove({ from, to });
    }
    return true;
  };

  /** Sélection d'une case au clavier : choisit une pièce, joue le coup, ou annule. */
  const activate = (square: string) => {
    if (selected && selected !== square && attempt(selected, square)) return;
    setSelection(movable.has(square) && selected !== square ? { fen, square } : null);
  };

  const placeGhost = (el: HTMLSpanElement | null) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!el || !rect) return;
    el.style.left = `${pointerRef.current.x - rect.left}px`;
    el.style.top = `${pointerRef.current.y - rect.top}px`;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || promo) return;
    const square = squareAt(e.clientX, e.clientY);
    if (!square) return;
    setCursor(square);
    if (selected && selected !== square && attempt(selected, square)) return;
    if (!movable.has(square)) {
      setSelection(null);
      return;
    }
    dragRef.current = { from: square, x: e.clientX, y: e.clientY, active: false, wasSelected: selected === square };
    pointerRef.current = { x: e.clientX, y: e.clientY };
    setSelection({ fen, square });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    pointerRef.current = { x: e.clientX, y: e.clientY };
    if (!drag.active && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > DRAG_THRESHOLD) {
      drag.active = true;
      setDragging(drag.from);
    }
    if (drag.active) placeGhost(ghostRef.current);
  };

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    setDragging(null);
    if (drag.active) {
      const square = squareAt(e.clientX, e.clientY);
      if (square && square !== drag.from && !attempt(drag.from, square)) onIllegal?.();
    } else if (drag.wasSelected) {
      setSelection(null); // second clic sur la même pièce : on la désélectionne
    }
  };

  const onPointerCancel = () => {
    dragRef.current = null;
    setDragging(null);
  };

  const onSquareKey = (e: KeyboardEvent<HTMLButtonElement>, square: string) => {
    const dir = flipped ? -1 : 1;
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-dir, 0],
      ArrowRight: [dir, 0],
      ArrowUp: [0, dir],
      ArrowDown: [0, -dir],
    };
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activate(square);
    } else if (e.key === "Escape") {
      setSelection(null);
    } else if (steps[e.key]) {
      e.preventDefault();
      const f = Math.max(0, Math.min(7, square.charCodeAt(0) - 97 + steps[e.key][0]));
      const r = Math.max(1, Math.min(8, parseInt(square[1], 10) + steps[e.key][1]));
      const next = FILES[f] + r;
      setCursor(next);
      containerRef.current?.querySelector<HTMLButtonElement>(`[data-square="${next}"]`)?.focus();
    }
  };

  const squares = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const rr = flipped ? 7 - r : r;
      const cc = flipped ? 7 - c : c;
      const name = FILES[cc] + (8 - rr);
      const light = (rr + cc) % 2 === 0;
      const piece = board[rr][cc];
      const isTarget = targets.has(name);
      const isLast = lastMove && (lastMove.from === name || lastMove.to === name);
      const interactive = isTarget || movable.has(name);

      const label = [
        name,
        piece ? pieceLabel(piece.type, piece.color) : "case vide",
        selected === name && "sélectionnée",
        isTarget && (piece ? "capture possible" : "coup possible"),
        checkSquare === name && "en échec",
      ]
        .filter(Boolean)
        .join(", ");

      squares.push(
        <button
          key={name}
          type="button"
          data-square={name}
          tabIndex={cursor === name ? 0 : -1}
          aria-label={label}
          onFocus={() => setCursor(name)}
          onKeyDown={(e) => onSquareKey(e, name)}
          className={`relative flex items-center justify-center focus-visible:z-30 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-brand-light ${
            interactive ? "cursor-pointer touch-none" : "cursor-default"
          }`}
        >
          {isLast && <span className="absolute inset-0 bg-sq-highlight" />}
          {selected === name && <span className="absolute inset-0 bg-sq-selected" />}
          {checkSquare === name && <span className="sq-check absolute inset-0" />}
          {piece && (
            <Piece
              key={lastMove?.to === name ? `piece-${fen}` : "piece"}
              type={piece.type}
              color={piece.color}
              className={`relative z-10 ${dragging === name ? "opacity-30" : ""} ${lastMove?.to === name ? "piece-land" : ""}`}
            />
          )}
          {isTarget &&
            (piece ? (
              <span className="sq-capture absolute inset-0 z-10" />
            ) : (
              <span className="absolute z-10 size-[30%] rounded-full bg-sq-target" />
            ))}
          {c === 0 && (
            <span className={`coord-label absolute left-1 top-1 ${light ? "text-sq-dark" : "text-sq-light"}`} aria-hidden="true">
              {8 - rr}
            </span>
          )}
          {r === 7 && (
            <span className={`coord-label absolute bottom-1 right-1 ${light ? "text-sq-dark" : "text-sq-light"}`} aria-hidden="true">
              {FILES[cc]}
            </span>
          )}
          {badge && lastMove?.to === name && (
            <MoveBadge key={`badge-${fen}`} cls={badge} className="move-badge-board badge-pop absolute right-[3%] top-[3%] z-30" />
          )}
        </button>,
      );
    }
  }

  const draggedPiece = dragging ? game.get(dragging as Square) : null;

  return (
    <div
      ref={containerRef}
      data-board
      role="group"
      aria-label={`Échiquier, trait aux ${turn === "w" ? "Blancs" : "Noirs"}. Flèches pour se déplacer, Entrée pour choisir une pièce puis sa case d’arrivée.`}
      // Un clic de souris ne doit pas garder le focus sur une case : les flèches du clavier continuent de parcourir la partie.
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      style={{ backgroundImage: `url(${WOOD_URL})` }}
      className={`board-container board-turn relative grid size-board select-none grid-cols-8 grid-rows-8 overflow-hidden rounded-md bg-sq-dark bg-cover shadow-2xl shadow-black/50 ${
        dragging ? "cursor-grabbing" : ""
      }`}
    >
      {squares}
      {arrow && <SuggestionArrow move={arrow} flipped={flipped} />}
      {draggedPiece && (
        <span
          ref={(el) => {
            ghostRef.current = el;
            placeGhost(el);
          }}
          className="pointer-events-none absolute z-40 size-[12.5cqw] -translate-x-1/2 -translate-y-1/2 scale-110"
        >
          <Piece type={draggedPiece.type} color={draggedPiece.color} />
        </span>
      )}
      {promo && (
        <PromotionPicker
          color={turn}
          onPick={(piece) => {
            setPromotion(null);
            setSelection(null);
            onMove({ from: promo.from, to: promo.to, promotion: piece });
          }}
          onCancel={() => setPromotion(null)}
        />
      )}
    </div>
  );
}

/** Choix de la pièce de promotion, affiché par-dessus l'échiquier. */
function PromotionPicker({ color, onPick, onCancel }: { color: Color; onPick: (piece: string) => void; onCancel: () => void }) {
  const firstRef = useRef<HTMLButtonElement>(null);
  useEffect(() => firstRef.current?.focus(), []);

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/55"
      onClick={onCancel}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
        e.stopPropagation();
      }}
    >
      <div
        role="dialog"
        aria-label="Promotion : choisir la pièce"
        className="flex gap-[2cqw] rounded-xl bg-surface p-[2.5cqw] shadow-2xl ring-1 ring-line"
        onClick={(e) => e.stopPropagation()}
      >
        {PROMOTIONS.map((piece, i) => (
          <button
            key={piece}
            ref={i === 0 ? firstRef : undefined}
            type="button"
            aria-label={`Promouvoir en ${PIECE_NAMES[piece].name}`}
            onClick={() => onPick(piece)}
            className="flex size-[15cqw] items-center justify-center rounded-lg bg-sq-dark p-[1.5cqw] transition hover:bg-sq-light focus-visible:outline-3 focus-visible:outline-gold"
          >
            <Piece type={piece} color={color} />
          </button>
        ))}
      </div>
    </div>
  );
}
