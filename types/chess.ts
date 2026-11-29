import type { Move } from "chess.js";

export type Color = "w" | "b";

export type MoveClass =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "book"
  | "forced"
  | "inaccuracy"
  | "miss"
  | "mistake"
  | "blunder";

/** Évaluation d'une position, toujours du point de vue des Blancs. */
export interface PositionEval {
  cp: number;
  mate: number | null;
  best: string | null;
  bestSan: string | null;
  pv: string[];
  pvSan: string[];
  /** Score du deuxième meilleur coup (MultiPV 2), s'il existe. */
  secondCp: number | null;
  /** Faux tant que le moteur n'a pas atteint la profondeur demandée (évaluation provisoire). */
  final: boolean;
}

export interface MoveResult {
  cls: MoveClass;
  /** Perte de chances de gain (0-100) pour le joueur qui a joué le coup. */
  delta: number;
  accuracy: number;
  color: Color;
}

export interface LoadedGame {
  fens: string[];
  moves: Move[];
  white: string;
  black: string;
}

/** Une position de l'arbre de partie (ligne principale + variantes). */
export interface GameNode {
  id: string;
  parent: string | null;
  /** children[0] prolonge la ligne courante, les suivants sont des variantes. */
  children: string[];
  /** Coup qui mène à cette position (null pour la racine). */
  move: Move | null;
  fen: string;
  ply: number;
}

export interface GameTree {
  nodes: Record<string, GameNode>;
  rootId: string;
  currentId: string;
  /** Dernier enfant visité de chaque nœud : « coup suivant » reste dans la variante explorée. */
  preferred: Record<string, string>;
  nextId: number;
  /** Change à chaque nouvelle partie (import, remise à zéro). */
  epoch: number;
  white: string;
  black: string;
  /** Vrai si la ligne principale vient d'un PGN importé. */
  imported: boolean;
}

export type FeedbackKind = "move" | "capture" | "castle" | "check" | "promote" | "mate" | "end" | "illegal";

export interface Settings {
  sound: boolean;
  vibration: boolean;
  suggestions: boolean;
}
