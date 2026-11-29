import type { MoveClass } from "@/types/chess";

export const MATE_SCORE = 100_000;

export const DEFAULT_DEPTH = 14;

export const DEPTH_OPTIONS = [
  { value: 10, label: "10 (rapide)" },
  { value: 12, label: "12" },
  { value: 14, label: "14 (conseillé)" },
  { value: 16, label: "16 (lent)" },
  { value: 18, label: "18 (très lent)" },
];

/** Couleurs : variables --color-move-* de app/globals.css. */
/** `symbol` : annotation affichée dans la pastille ; null quand la pastille utilise un pictogramme (components/ui/Badge.tsx). */
export const MOVE_CLASSES: Record<MoveClass, { label: string; phrase: string; symbol: string | null; color: string }> = {
  brilliant: { phrase: "est un coup brillant", label: "Brillant", symbol: "!!", color: "var(--color-move-brilliant)" },
  great: { phrase: "est le coup clé", label: "Coup clé", symbol: "!", color: "var(--color-move-great)" },
  best: { phrase: "est le meilleur coup", label: "Meilleur coup", symbol: null, color: "var(--color-move-best)" },
  excellent: { phrase: "est excellent", label: "Excellent", symbol: null, color: "var(--color-move-excellent)" },
  good: { phrase: "est un bon coup", label: "Bon", symbol: null, color: "var(--color-move-good)" },
  book: { phrase: "est un coup théorique", label: "Théorique", symbol: null, color: "var(--color-move-book)" },
  forced: { phrase: "est forcé", label: "Forcé", symbol: null, color: "var(--color-move-forced)" },
  inaccuracy: { phrase: "est une imprécision", label: "Imprécision", symbol: "?!", color: "var(--color-move-inaccuracy)" },
  miss: { phrase: "est une occasion manquée", label: "Coup manqué", symbol: null, color: "var(--color-move-miss)" },
  mistake: { phrase: "est une erreur", label: "Erreur", symbol: "?", color: "var(--color-move-mistake)" },
  blunder: { phrase: "est une gaffe", label: "Gaffe", symbol: "??", color: "var(--color-move-blunder)" },
};

export const MOVE_CLASS_ORDER: MoveClass[] = [
  "brilliant",
  "great",
  "best",
  "excellent",
  "good",
  "book",
  "forced",
  "inaccuracy",
  "miss",
  "mistake",
  "blunder",
];

/** Coups qui méritent une explication « qu'aurait-il fallu jouer ». */
export const BAD_CLASSES: MoveClass[] = ["inaccuracy", "miss", "mistake", "blunder"];

export const PIECE_VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const PIECE_NAMES: Record<string, { name: string; the: string; a: string }> = {
  p: { name: "pion", the: "le pion", a: "un pion" },
  n: { name: "cavalier", the: "le cavalier", a: "un cavalier" },
  b: { name: "fou", the: "le fou", a: "un fou" },
  r: { name: "tour", the: "la tour", a: "une tour" },
  q: { name: "dame", the: "la dame", a: "une dame" },
  k: { name: "roi", the: "le roi", a: "un roi" },
};

export const EXAMPLE_PGN = `[White "Paul Morphy"]
[Black "Duc de Brunswick"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;
