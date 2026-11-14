"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { MoveBadge } from "@/components/ui/Badge";
import { Icon } from "@/components/ui/Icon";
import type { GameTree, MoveResult } from "@/types/chess";

interface MoveListProps {
  tree: GameTree;
  mainIds: string[];
  results: Record<string, MoveResult>;
  onSelect: (id: string) => void;
  onDeleteVariation: (id: string) => void;
}

/** Numéro du coup : « 12. » pour les Blancs, « 12… » pour les Noirs. */
function moveNumber(ply: number, startFen: string): string {
  const [, turn, , , , full] = startFen.split(" ");
  const offset = (parseInt(full ?? "1", 10) - 1) * 2 + (turn === "b" ? 1 : 0);
  const absolute = offset + ply;
  return absolute % 2 === 1 ? `${(absolute + 1) / 2}.` : `${absolute / 2}…`;
}

export function MoveList({ tree, mainIds, results, onSelect, onDeleteVariation }: MoveListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const startFen = tree.nodes[tree.rootId].fen;
  const currentId = tree.currentId;

  // On fait défiler uniquement la liste (jamais la page) pour garder le coup affiché visible.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const active = container.querySelector<HTMLElement>("[aria-current='true']");
    if (!active) {
      container.scrollTop = 0;
      return;
    }
    const box = container.getBoundingClientRect();
    const rect = active.getBoundingClientRect();
    if (rect.top < box.top) container.scrollTop -= box.top - rect.top + 8;
    else if (rect.bottom > box.bottom) container.scrollTop += rect.bottom - box.bottom + 8;
  }, [currentId, tree.nodes]);

  /** Coup de la ligne principale : une cellule de la grille. */
  const mainCell = (id: string) => {
    const node = tree.nodes[id];
    const active = currentId === id;
    const res = results[id];
    return (
      <button
        type="button"
        aria-current={active ? "true" : undefined}
        onClick={() => onSelect(id)}
        className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-left font-semibold transition focus-visible:outline-2 focus-visible:outline-gold ${
          active ? "bg-surface-3 text-cream" : "text-ink hover:bg-surface-2"
        }`}
      >
        {res ? <MoveBadge cls={res.cls} /> : <span className="size-5 shrink-0" />}
        {node.move!.san}
      </button>
    );
  };

  /** Une variante, écrite à la suite comme dans un livre ; les sous-variantes sont entre parenthèses. */
  const variationLine = (startId: string): ReactNode[] => {
    const out: ReactNode[] = [];
    let id: string | undefined = startId;
    let alternatives: string[] = [];
    let needNumber = true;
    while (id) {
      const node = tree.nodes[id];
      const active = currentId === id;
      const res = results[id];
      const white = node.move!.color === "w";
      out.push(
        <button
          key={id}
          type="button"
          aria-current={active ? "true" : undefined}
          onClick={() => onSelect(node.id)}
          className={`inline-flex items-center gap-1 rounded px-1 py-0.5 align-middle transition focus-visible:outline-2 focus-visible:outline-gold ${
            active ? "bg-surface-3 text-cream" : "text-ink-soft hover:bg-surface-2 hover:text-cream"
          }`}
        >
          {(needNumber || white) && <span className="font-mono text-2xs text-muted">{moveNumber(node.ply, startFen)}</span>}
          {res && <MoveBadge cls={res.cls} className="size-3.5" />}
          {node.move!.san}
        </button>,
      );
      needNumber = false;
      for (const alt of alternatives) {
        out.push(
          <span key={`sub-${alt}`} className="text-muted">
            ({variationLine(alt)})
          </span>,
        );
        needNumber = true;
      }
      const children: string[] = node.children;
      id = children[0];
      alternatives = children.slice(1);
    }
    return out;
  };

  /** Variantes qui partent de la même position qu'un coup de la ligne principale. */
  const variationsOf = (id: string | null) => {
    if (!id) return null;
    const siblings = tree.nodes[tree.nodes[id].parent!].children.filter((c) => c !== id);
    return siblings.map((alt) => (
      <div key={alt} className="col-span-3 my-1 ml-3 flex items-start gap-1 rounded-md border-l-2 border-gold/50 bg-background/60 py-1 pl-2 pr-1">
        <div className="min-w-0 flex-1 text-xs font-medium leading-6">{variationLine(alt)}</div>
        <button
          type="button"
          aria-label={`Supprimer la variante ${moveNumber(tree.nodes[alt].ply, startFen)} ${tree.nodes[alt].move!.san}`}
          title="Supprimer la variante"
          onClick={() => onDeleteVariation(alt)}
          className="rounded p-1 text-muted transition hover:bg-surface-2 hover:text-danger focus-visible:outline-2 focus-visible:outline-gold"
        >
          <Icon name="close" className="size-3.5" />
        </button>
      </div>
    ));
  };

  const moves = mainIds.slice(1);
  const rows: { num: string; white: string | null; black: string | null }[] = [];
  let i = 0;
  if (moves.length && tree.nodes[moves[0]].move!.color === "b") {
    rows.push({ num: moveNumber(0, startFen), white: null, black: moves[0] });
    i = 1;
  }
  for (; i < moves.length; i += 2) {
    rows.push({ num: moveNumber(tree.nodes[moves[i]].ply, startFen), white: moves[i], black: moves[i + 1] ?? null });
  }

  return (
    <div ref={containerRef} className="scroll-thin relative min-h-24 flex-1 overflow-y-auto px-2" aria-label="Liste des coups">
      <div className="grid grid-moves text-sm">
        {rows.map((row) => (
          <div key={row.white ?? row.black} className="contents">
            <span className="flex items-center px-2 font-mono text-xs text-muted">{row.num.replace("…", ".")}</span>
            {row.white ? mainCell(row.white) : <span className="px-2 py-1.5 text-muted">…</span>}
            {row.black ? mainCell(row.black) : <span />}
            {variationsOf(row.white)}
            {variationsOf(row.black)}
          </div>
        ))}
      </div>
    </div>
  );
}
