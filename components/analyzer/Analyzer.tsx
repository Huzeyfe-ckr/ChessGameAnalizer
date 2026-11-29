"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Chess } from "chess.js";
import { Board, type MoveInput } from "@/components/analyzer/Board";
import { CoachBubble } from "@/components/analyzer/CoachBubble";
import { EvalBar } from "@/components/analyzer/EvalBar";
import { EvalGraph } from "@/components/analyzer/EvalGraph";
import { MoveList } from "@/components/analyzer/MoveList";
import { PgnInput } from "@/components/analyzer/PgnInput";
import { PlayerRow } from "@/components/analyzer/PlayerRow";
import { Summary } from "@/components/analyzer/Summary";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ToggleButton } from "@/components/ui/ToggleButton";
import { useGameAnalysis } from "@/hooks/useGameAnalysis";
import { useSettings } from "@/hooks/useSettings";
import { gameAccuracy } from "@/lib/rating";
import { feedback, feedbackForMove, unlockAudio, vibrationSupported } from "@/lib/feedback";
import { openingName } from "@/lib/openings";
import { mainlineAnchor, nextId, pathTo, variationRoot } from "@/lib/tree";

type Tab = "import" | "moves" | "summary";

const TABS: [Tab, string][] = [
  ["moves", "Coups"],
  ["summary", "Résumé"],
  ["import", "Importer"],
];

const noSubscribe = () => () => {};

/** Message de fin de partie pour la position, ou null si la partie continue. */
function gameOverMessage(fen: string): string | null {
  const game = new Chess(fen);
  if (game.isCheckmate()) return `Échec et mat — victoire des ${game.turn() === "w" ? "Noirs" : "Blancs"}.`;
  if (game.isStalemate()) return "Pat — la partie est nulle.";
  if (game.isDraw()) return "Partie nulle (matériel insuffisant ou règle des 50 coups).";
  return null;
}

export function Analyzer() {
  const analysis = useGameAnalysis();
  const { tree, evals, results, mainIds, batch, thinking, progress, error } = analysis;
  const { play, goTo, back, forward, toStart, toEnd, toMainline, removeVariation } = analysis;
  const { settings, toggle } = useSettings();
  const canVibrate = useSyncExternalStore(noSubscribe, vibrationSupported, () => false);
  const [flipped, setFlipped] = useState(false);
  const flip = useCallback(() => setFlipped((f) => !f), []);
  const [tab, setTab] = useState<Tab>("import");

  const node = tree.nodes[tree.currentId];
  const parent = node.parent ? tree.nodes[node.parent] : null;
  const evalNow = evals[node.id] ?? null;
  const evalBefore = parent ? (evals[parent.id] ?? null) : null;
  const result = results[node.id] ?? null;
  const hasMoves = mainIds.length > 1;
  const hasNext = nextId(tree, node.id) !== null;
  const variation = useMemo(() => variationRoot(tree, tree.currentId), [tree]);
  const gameOver = useMemo(() => gameOverMessage(node.fen), [node.fen]);
  const opening = useMemo(() => {
    const path = pathTo(tree, tree.currentId).reverse();
    for (const id of path) {
      const name = openingName(tree.nodes[id].fen);
      if (name) return name;
    }
    return null;
  }, [tree]);

  // Données de la ligne principale pour le graphique, le résumé et la précision.
  const mainEvals = useMemo(() => mainIds.map((id) => evals[id] ?? null), [mainIds, evals]);
  const mainResults = useMemo(() => mainIds.slice(1).map((id) => results[id] ?? null), [mainIds, results]);
  // Précision façon Lichess, recalculée au fil de l'analyse (jusqu'à la première position non analysée).
  const stats = useMemo(() => gameAccuracy(mainEvals, tree.nodes[tree.rootId].fen.split(" ")[1] === "b" ? "b" : "w"), [mainEvals, tree.nodes, tree.rootId]);
  const graphPly = useMemo(() => mainIds.indexOf(mainlineAnchor(tree, tree.currentId)), [mainIds, tree]);

  // Son et vibration à chaque changement de position (coup joué, navigation, retour en arrière).
  const previousRef = useRef({ epoch: tree.epoch, id: tree.currentId });
  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = { epoch: tree.epoch, id: tree.currentId };
    if (previous.epoch !== tree.epoch || previous.id === tree.currentId) return;
    const current = tree.nodes[tree.currentId];
    const left = tree.nodes[previous.id];
    // En revenant d'un coup en arrière, on rejoue le son du coup que l'on vient de quitter.
    const undone = left?.parent === current.id;
    const moved = undone ? left : current;
    if (!moved.move) return;
    feedback(feedbackForMove(moved.move, !undone && gameOverMessage(current.fen) !== null), settings);
    // Seul le changement de position déclenche le retour sonore (pas un changement de réglage).
  }, [tree.currentId, tree.epoch]);

  // Les navigateurs n'autorisent le son qu'après un premier geste de l'utilisateur.
  useEffect(() => {
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    window.addEventListener("keydown", unlockAudio, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
    };
  }, []);

  const handleMove = useCallback(
    (input: MoveInput) => {
      if (play(input)) setTab((t) => (t === "import" ? "moves" : t));
      else feedback(["illegal"], settings);
    },
    [play, settings],
  );

  const startAnalysis = useCallback(
    (pgn: string, depth: number) => {
      if (!analysis.loadPgn(pgn, depth)) return;
      setTab("moves");
      document.getElementById("analyser")?.scrollIntoView({ behavior: "smooth" });
    },
    [analysis],
  );

  const newGame = () => {
    analysis.reset();
    setTab("import");
  };

  /** Remplace le coup affiché par le coup conseillé, dans une variante. */
  const showBest = () => {
    if (!parent || !evalBefore?.best) return;
    const uci = evalBefore.best;
    goTo(parent.id);
    play({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  };

  // Navigation au clavier dans la partie (hors échiquier et champs de saisie, qui ont leurs propres touches).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (target && ["TEXTAREA", "SELECT", "INPUT"].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // « X » retourne l'échiquier, comme sur chess.com (y compris quand une case a le focus).
      if (e.key === "x" || e.key === "X") {
        e.preventDefault();
        flip();
        return;
      }
      if (target?.closest("[data-board]")) return;
      const actions: Record<string, () => void> = {
        ArrowLeft: back,
        ArrowRight: forward,
        ArrowUp: toStart,
        ArrowDown: toEnd,
        Home: toStart,
        End: toEnd,
      };
      const action = actions[e.key];
      if (action) {
        e.preventDefault(); // empêche la page de défiler
        action();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [back, forward, toStart, toEnd, flip]);

  const white = { name: tree.white, color: "w" as const, accuracy: stats.w?.accuracy ?? null };
  const black = { name: tree.black, color: "b" as const, accuracy: stats.b?.accuracy ?? null };
  const top = flipped ? white : black;
  const bottom = flipped ? black : white;

  const navigation: { label: string; icon: IconName; action: () => void; disabled?: boolean; primary?: boolean; pressed?: boolean }[] = [
    { label: "Début de la partie (↑)", icon: "start", action: toStart, disabled: !parent },
    { label: "Coup précédent (←)", icon: "back", action: back, disabled: !parent },
    { label: "Coup suivant (→)", icon: "forward", action: forward, disabled: !hasNext, primary: true },
    { label: "Fin de la ligne (↓)", icon: "end", action: toEnd, disabled: !hasNext },
    { label: "Retourner l’échiquier (X)", icon: "flip", action: flip, pressed: flipped },
  ];

  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-5 py-6 lg:h-analyzer lg:grid-analyzer lg:px-8">
      {/* ---------- Échiquier ---------- */}
      <div className="flex min-h-0 items-center justify-center">
        <div className="grid grid-board">
          <span />
          <PlayerRow {...top} />
          <EvalBar evaluation={evalNow} flipped={flipped} />
          <Board
            key={flipped ? "black-side" : "white-side"}
            fen={node.fen}
            lastMove={node.move}
            badge={result?.cls ?? null}
            arrow={settings.suggestions && !gameOver ? (evalNow?.best ?? null) : null}
            flipped={flipped}
            onMove={handleMove}
            onIllegal={() => feedback(["illegal"], settings)}
          />
          <span />
          <PlayerRow {...bottom} />
        </div>
      </div>

      {/* ---------- Panneau « Bilan » ---------- */}
      <Card className="flex h-panel-mobile min-h-0 flex-col overflow-hidden lg:h-full">
        <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="flex items-center gap-2.5 font-display text-xl text-cream">
            <span className="hidden size-7 items-center justify-center rounded-full bg-move-best text-sm text-cream sm:flex" aria-hidden="true">
              ★
            </span>
            Bilan
          </h2>
          <div className="flex items-center gap-1.5">
            <ToggleButton label="Suggestions du moteur" icon="hint" pressed={settings.suggestions} onToggle={() => toggle("suggestions")} />
            <ToggleButton
              label="Sons"
              icon={settings.sound ? "sound" : "soundOff"}
              pressed={settings.sound}
              onToggle={() => {
                toggle("sound");
                if (!settings.sound) feedback(["move"], { sound: true, vibration: false });
              }}
            />
            <ToggleButton
              label="Vibrations"
              icon="vibration"
              pressed={canVibrate && settings.vibration}
              disabled={!canVibrate}
              onToggle={() => {
                toggle("vibration");
                if (!settings.vibration) feedback(["move"], { sound: false, vibration: true });
              }}
            />
            {hasMoves && (
              <Button variant="ghost" size="sm" className="whitespace-nowrap" onClick={newGame}>
                Nouvelle partie
              </Button>
            )}
          </div>
        </header>

        {analysis.engineError && (
          <div role="alert" className="flex items-center justify-between gap-3 border-b border-line bg-danger/10 px-5 py-2">
            <p className="text-xs text-danger">{analysis.engineError}</p>
            <Button size="sm" onClick={analysis.retryEngine}>
              Réessayer
            </Button>
          </div>
        )}

        {batch ? (
          <div className="flex items-center gap-3 border-b border-line px-5 py-3">
            <div className="flex-1">
              <ProgressBar value={progress} />
              <p className="mt-1.5 text-xs text-muted" role="status">
                Analyse de la partie : {Math.round(progress * 100)} %
              </p>
            </div>
            <Button variant="danger" size="sm" onClick={analysis.stop}>
              Arrêter
            </Button>
          </div>
        ) : (
          hasMoves &&
          progress < 1 && (
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-2">
              <p className="text-xs text-muted">Seuls les coups consultés sont analysés.</p>
              <Button size="sm" onClick={analysis.analyseAll}>
                Analyser toute la partie
              </Button>
            </div>
          )
        )}

        {/* Onglets */}
        <div className="flex gap-1 border-b border-line px-3" role="tablist" aria-label="Contenu du panneau">
          {TABS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`border-b-2 px-3 py-3 text-sm font-semibold transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold ${
                tab === id ? "border-gold text-cream" : "border-transparent text-muted hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "import" && <PgnInput error={error} onAnalyse={startAnalysis} />}

        {tab === "summary" &&
          (hasMoves ? (
            <Summary results={mainResults} stats={stats} complete={progress === 1} white={tree.white} black={tree.black} />
          ) : (
            <p className="flex-1 p-5 text-sm text-ink-soft">Aucun coup pour l’instant : joue sur l’échiquier ou importe une partie.</p>
          ))}

        {tab === "moves" && (
          <>
            <div className="scroll-thin max-h-[46%] shrink-0 overflow-y-auto p-4 pb-3">
              <CoachBubble
                move={node.move}
                prevMove={parent?.move ?? null}
                result={result}
                evalBefore={evalBefore}
                evalNow={evalNow}
                opening={opening}
                gameOver={gameOver}
                showSuggestion={settings.suggestions}
                thinking={thinking}
                onRetry={back}
                onShowBest={showBest}
              />
            </div>
            {variation && (
              <div className="mx-4 mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-gold/40 bg-gold/10 px-3 py-1.5">
                <p className="flex items-center gap-2 text-sm font-semibold text-gold">
                  <Icon name="branch" className="size-4" />
                  Variante
                </p>
                <div className="flex gap-2">
                  <Button size="sm" onClick={toMainline}>
                    Ligne principale
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => removeVariation(variation)}>
                    Supprimer
                  </Button>
                </div>
              </div>
            )}
            {opening && (
              <p className="shrink-0 truncate border-t border-line px-5 py-2 text-xs text-muted">
                Ouverture : <span className="font-semibold text-ink-soft">{opening}</span>
              </p>
            )}
            <MoveList tree={tree} mainIds={mainIds} results={results} onSelect={goTo} onDeleteVariation={removeVariation} />
            {hasMoves && (
              <div className="px-5 pb-3 pt-2">
                <EvalGraph evals={mainEvals} results={mainResults} ply={graphPly} onSelect={(i) => goTo(mainIds[Math.max(0, Math.min(mainIds.length - 1, i))])} />
              </div>
            )}
          </>
        )}

        {/* Navigation */}
        <div className="grid grid-cols-5 gap-2 border-t border-line p-3">
          {navigation.map((item) => (
            <Button key={item.icon} variant={item.primary ? "accent" : "secondary"} aria-label={item.label} title={item.label} aria-pressed={item.pressed} disabled={item.disabled} onClick={item.action}>
              <Icon name={item.icon} />
            </Button>
          ))}
        </div>
      </Card>
    </div>
  );
}
