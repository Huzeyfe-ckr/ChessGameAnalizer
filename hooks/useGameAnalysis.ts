"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Move } from "chess.js";
import { classifyMove, mateToCp, pvToSan, terminalEval, uciToSan } from "@/lib/analysis";
import { DEFAULT_DEPTH } from "@/lib/constants";
import { StockfishEngine, type RawEval } from "@/lib/engine";
import { openingName } from "@/lib/openings";
import { loadGame } from "@/lib/pgn";
import * as T from "@/lib/tree";
import type { GameTree, LoadedGame, MoveResult, PositionEval } from "@/types/chess";

type Evals = Record<string, PositionEval>;

/** Profondeur maximale pour les positions explorées à la main (réponse en une seconde environ). */
const INTERACTIVE_DEPTH = 12;

/**
 * État de la partie : un arbre de positions (ligne principale + variantes), la position affichée,
 * et les évaluations de Stockfish. Le moteur analyse en priorité la position affichée (et celle
 * d'avant, pour classer le coup), puis le reste de la ligne principale si une analyse complète est lancée.
 */
export function useGameAnalysis() {
  const [tree, setTreeState] = useState<GameTree>(() => T.createTree());
  const [rawEvals, setEvalsState] = useState<Evals>({});
  const [batch, setBatchState] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  /** Panne du moteur, affichée à part des erreurs de PGN (onglet « Importer »). */
  const [engineError, setEngineError] = useState("");
  const [seconds, setSeconds] = useState<number | null>(null);

  const treeRef = useRef(tree);
  const evalsRef = useRef<Evals>({});
  const batchRef = useRef(false);
  const depthRef = useRef(DEFAULT_DEPTH);
  const engineRef = useRef<StockfishEngine | null>(null);
  /** Nœud en cours d'analyse ; `discard` demande d'ignorer son résultat (analyse interrompue). */
  const jobRef = useRef<{ id: string; discard: boolean } | null>(null);
  const batchStartRef = useRef(0);

  useEffect(() => () => engineRef.current?.terminate(), []);

  const publish = useCallback((id: string, value: PositionEval) => {
    evalsRef.current = { ...evalsRef.current, [id]: value };
    setEvalsState(evalsRef.current);
  }, []);

  const pump = useCallback(async () => {
    if (jobRef.current) return;
    const current = treeRef.current;
    const known = evalsRef.current;
    const node = current.nodes[current.currentId];

    // `interactive` : position que l'utilisateur regarde, analysée moins profondément pour répondre vite.
    let target: string | null = null;
    let interactive = true;
    // Position affichée d'abord, puis celles qui y mènent (pour classer tous les coups joués).
    const pending = T.pathTo(current, node.id).reverse().find((id) => !known[id]?.final);
    if (pending) target = pending;
    else if (batchRef.current) {
      target = T.mainline(current).find((id) => !known[id]?.final) ?? null;
      interactive = false;
    }

    if (!target) {
      setThinking(false);
      if (batchRef.current) {
        batchRef.current = false;
        setBatchState(false);
        setSeconds((performance.now() - batchStartRef.current) / 1000);
      }
      return;
    }

    const fen = current.nodes[target].fen;
    const job = { id: target, discard: false };
    jobRef.current = job;
    setThinking(true);

    let result = terminalEval(fen);
    if (!result) {
      try {
        engineRef.current ??= new StockfishEngine();
        const toEval = (raw: RawEval, final: boolean): PositionEval => ({
          ...raw,
          bestSan: uciToSan(fen, raw.best),
          pvSan: pvToSan(fen, raw.pv),
          final,
        });
        const depth = interactive ? Math.min(depthRef.current, INTERACTIVE_DEPTH) : depthRef.current;
        const raw = await engineRef.current.analyse(fen, depth, (partial) => {
          if (!job.discard) publish(target, toEval(partial, false));
        });
        result = toEval(raw, true);
      } catch (e) {
        // Le moteur est inutilisable : on l'abandonne, une nouvelle analyse en relancera un neuf.
        engineRef.current?.terminate();
        engineRef.current = null;
        setEngineError(`Stockfish ne répond pas : ${e instanceof Error ? e.message : e}.`);
        // L'analyse complète reste « en cours » : « Réessayer » la reprendra là où elle s'est arrêtée.
        jobRef.current = null;
        setThinking(false);
        return;
      }
    }

    jobRef.current = null;
    setEngineError("");
    if (!job.discard) publish(target, result);
    void pump();
  }, [publish]);

  /** Interrompt l'analyse en cours si elle ne concerne pas la position affichée. */
  const prioritise = useCallback(() => {
    const job = jobRef.current;
    const current = treeRef.current;
    const node = current.nodes[current.currentId];
    if (job && !job.discard && job.id !== node.id && job.id !== node.parent && !evalsRef.current[node.id]?.final) {
      job.discard = true;
      engineRef.current?.stop();
    }
  }, []);

  const commit = useCallback(
    (next: GameTree) => {
      if (next === treeRef.current) return;
      treeRef.current = next;
      setTreeState(next);
      prioritise();
      void pump();
    },
    [prioritise, pump],
  );

  const abortJob = useCallback(() => {
    if (jobRef.current) {
      jobRef.current.discard = true;
      engineRef.current?.stop();
    }
  }, []);

  const startNew = useCallback(
    (next: GameTree, analyseAll: boolean) => {
      abortJob();
      evalsRef.current = {};
      setEvalsState({});
      setError("");
      setSeconds(null);
      batchRef.current = analyseAll;
      setBatchState(analyseAll);
      batchStartRef.current = performance.now();
      treeRef.current = next;
      setTreeState(next);
      void pump();
    },
    [abortJob, pump],
  );

  /** Importe un PGN et lance l'analyse de toute la partie. Renvoie false si le texte est illisible. */
  const loadPgn = useCallback(
    (pgn: string, depth: number): boolean => {
      let loaded: LoadedGame;
      try {
        loaded = loadGame(pgn);
      } catch (e) {
        setError(e instanceof Error ? e.message : "PGN invalide.");
        return false;
      }
      depthRef.current = depth;
      startNew(T.treeFromGame(loaded), true);
      return true;
    },
    [startNew],
  );

  const reset = useCallback(() => startNew(T.createTree(), false), [startNew]);

  const stop = useCallback(() => {
    batchRef.current = false;
    setBatchState(false);
    abortJob();
  }, [abortJob]);

  /** (Re)lance l'analyse de toute la ligne principale. */
  const analyseAll = useCallback(() => {
    setEngineError("");
    batchRef.current = true;
    setBatchState(true);
    setSeconds(null);
    batchStartRef.current = performance.now();
    void pump();
  }, [pump]);

  /** Joue un coup sur l'échiquier depuis la position affichée. Renvoie le coup, ou null s'il est illégal. */
  const play = useCallback(
    (input: { from: string; to: string; promotion?: string }): Move | null => {
      const played = T.playMove(treeRef.current, input);
      if (!played) return null;
      commit(played.tree);
      return played.move;
    },
    [commit],
  );

  const goTo = useCallback((id: string) => commit(T.goTo(treeRef.current, id)), [commit]);
  const back = useCallback(() => {
    const parent = treeRef.current.nodes[treeRef.current.currentId].parent;
    if (parent) commit(T.goTo(treeRef.current, parent));
  }, [commit]);
  const forward = useCallback(() => {
    const next = T.nextId(treeRef.current, treeRef.current.currentId);
    if (next) commit(T.goTo(treeRef.current, next));
  }, [commit]);
  const toStart = useCallback(() => commit(T.goTo(treeRef.current, treeRef.current.rootId)), [commit]);
  const toEnd = useCallback(() => commit(T.goTo(treeRef.current, T.lastId(treeRef.current, treeRef.current.currentId))), [commit]);
  const toMainline = useCallback(() => {
    const anchor = T.mainlineAnchor(treeRef.current, treeRef.current.currentId);
    const moved = T.goTo(treeRef.current, anchor);
    // « Coup suivant » doit maintenant suivre la partie, plus la variante que l'on quitte.
    const preferred = { ...moved.preferred };
    delete preferred[anchor];
    commit({ ...moved, preferred });
  }, [commit]);
  const removeVariation = useCallback((id: string) => commit(T.deleteSubtree(treeRef.current, id)), [commit]);

  /**
   * Évaluations affichées. Quand le coup conseillé a été joué et que la position suivante est analysée,
   * on reprend son score : il voit un coup plus loin et évite les contradictions (un « meilleur coup » qui perd).
   */
  const evals = useMemo(() => {
    const out: Evals = {};
    for (const [id, ev] of Object.entries(rawEvals)) {
      const node = tree.nodes[id];
      if (!node) continue;
      const child = ev.best ? node.children.find((c) => T.moveUci(tree.nodes[c].move!) === ev.best) : undefined;
      const deeper = child ? rawEvals[child] : undefined;
      if (!deeper?.final) {
        out[id] = ev;
        continue;
      }
      const whiteToMove = node.fen.split(" ")[1] === "w";
      let mate = deeper.mate;
      if (mate === 0) mate = deeper.cp > 0 ? 1 : -1;
      else if (mate !== null && mate > 0 === whiteToMove) mate += mate > 0 ? 1 : -1;
      out[id] = { ...ev, cp: mate !== null ? mateToCp(mate) : deeper.cp, mate };
    }
    return out;
  }, [rawEvals, tree.nodes]);

  /** Classification de chaque coup analysé (clé : identifiant du nœud atteint par le coup). */
  const results = useMemo(() => {
    const out: Record<string, MoveResult> = {};
    const stack = [tree.rootId];
    while (stack.length) {
      const id = stack.pop()!;
      const node = tree.nodes[id];
      stack.push(...node.children);
      if (!node.move || !node.parent) continue;
      const before = evals[node.parent];
      const after = evals[id];
      if (!before || !after) continue;
      const parent = tree.nodes[node.parent];
      out[id] = classifyMove({
        move: node.move,
        before,
        after,
        prevMove: parent.move,
        // Le parent est toujours dépilé avant ses enfants : son résultat est déjà connu.
        prevResult: out[parent.id] ?? null,
        isBook: openingName(node.fen) !== null,
      });
    }
    return out;
  }, [tree.nodes, tree.rootId, evals]);

  const mainIds = useMemo(() => T.mainline(tree), [tree]);
  const progress = mainIds.filter((id) => evals[id]?.final).length / mainIds.length;

  return {
    tree,
    evals,
    results,
    mainIds,
    batch,
    thinking,
    progress,
    seconds,
    error,
    engineError,
    retryEngine: () => {
      setEngineError("");
      void pump();
    },
    loadPgn,
    reset,
    stop,
    analyseAll,
    play,
    goTo,
    back,
    forward,
    toStart,
    toEnd,
    toMainline,
    removeVariation,
  };
}
