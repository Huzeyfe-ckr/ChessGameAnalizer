import { Chess } from "chess.js";
import type { Move } from "chess.js";
import type { GameNode, GameTree, LoadedGame } from "@/types/chess";

let epochCounter = 0;

export function createTree(fen?: string): GameTree {
  const root: GameNode = { id: "n0", parent: null, children: [], move: null, fen: fen ?? new Chess().fen(), ply: 0 };
  return {
    nodes: { n0: root },
    rootId: "n0",
    currentId: "n0",
    preferred: {},
    nextId: 1,
    epoch: ++epochCounter,
    white: "Blancs",
    black: "Noirs",
    imported: false,
  };
}

/** Construit l'arbre à partir d'une partie importée : tous les coups forment la ligne principale. */
export function treeFromGame(game: LoadedGame): GameTree {
  const tree = createTree(game.fens[0]);
  let parent = tree.rootId;
  game.moves.forEach((move, i) => {
    const id = `n${tree.nextId++}`;
    tree.nodes[id] = { id, parent, children: [], move, fen: game.fens[i + 1], ply: i + 1 };
    tree.nodes[parent].children.push(id);
    parent = id;
  });
  return { ...tree, white: game.white, black: game.black, imported: true };
}

/** Identifiants de la ligne principale, racine comprise. */
export function mainline(tree: GameTree): string[] {
  const ids: string[] = [];
  let id: string | undefined = tree.rootId;
  while (id) {
    ids.push(id);
    id = tree.nodes[id].children[0];
  }
  return ids;
}

/** Chemin de la racine jusqu'au nœud (compris). */
export function pathTo(tree: GameTree, id: string): string[] {
  const path: string[] = [];
  let cur: string | null = id;
  while (cur) {
    path.unshift(cur);
    cur = tree.nodes[cur].parent;
  }
  return path;
}

/** Dernier nœud du chemin qui appartient à la ligne principale (point de départ de la variante). */
export function mainlineAnchor(tree: GameTree, id: string): string {
  const main = new Set(mainline(tree));
  let cur = id;
  while (!main.has(cur)) cur = tree.nodes[cur].parent!;
  return cur;
}

/** Racine de la variante qui contient le nœud, ou null s'il est sur la ligne principale. */
export function variationRoot(tree: GameTree, id: string): string | null {
  const main = new Set(mainline(tree));
  if (main.has(id)) return null;
  let cur = id;
  while (!main.has(tree.nodes[cur].parent!)) cur = tree.nodes[cur].parent!;
  return cur;
}

export function goTo(tree: GameTree, id: string): GameTree {
  if (!tree.nodes[id] || id === tree.currentId) return tree;
  const preferred = { ...tree.preferred };
  let cur = id;
  while (tree.nodes[cur].parent) {
    preferred[tree.nodes[cur].parent!] = cur;
    cur = tree.nodes[cur].parent!;
  }
  return { ...tree, currentId: id, preferred };
}

export function nextId(tree: GameTree, id: string): string | null {
  const node = tree.nodes[id];
  const pref = tree.preferred[id];
  if (pref && node.children.includes(pref)) return pref;
  return node.children[0] ?? null;
}

export function lastId(tree: GameTree, id: string): string {
  let cur = id;
  for (let next = nextId(tree, cur); next; next = nextId(tree, cur)) cur = next;
  return cur;
}

export const moveUci = (move: Move) => move.from + move.to + (move.promotion ?? "");

/**
 * Joue un coup depuis la position courante. Si ce coup existe déjà dans l'arbre on s'y rend,
 * sinon il prolonge la ligne (feuille) ou crée une variante (position déjà suivie d'un coup).
 */
export function playMove(
  tree: GameTree,
  input: { from: string; to: string; promotion?: string },
): { tree: GameTree; move: Move } | null {
  const parent = tree.nodes[tree.currentId];
  let move: Move;
  try {
    move = new Chess(parent.fen).move(input);
  } catch {
    return null;
  }
  const uci = moveUci(move);
  const existing = parent.children.find((c) => moveUci(tree.nodes[c].move!) === uci);
  if (existing) return { tree: goTo(tree, existing), move };

  const id = `n${tree.nextId}`;
  const node: GameNode = { id, parent: parent.id, children: [], move, fen: move.after, ply: parent.ply + 1 };
  const next: GameTree = {
    ...tree,
    nextId: tree.nextId + 1,
    nodes: { ...tree.nodes, [id]: node, [parent.id]: { ...parent, children: [...parent.children, id] } },
  };
  return { tree: goTo(next, id), move };
}

/** Supprime un nœud et toute sa descendance. La position courante remonte au parent si besoin. */
export function deleteSubtree(tree: GameTree, id: string): GameTree {
  const target = tree.nodes[id];
  if (!target?.parent) return tree;
  const nodes = { ...tree.nodes };
  const removed = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const cur = stack.pop()!;
    removed.add(cur);
    stack.push(...nodes[cur].children);
    delete nodes[cur];
  }
  const parent = nodes[target.parent];
  nodes[parent.id] = { ...parent, children: parent.children.filter((c) => c !== id) };
  const preferred = Object.fromEntries(Object.entries(tree.preferred).filter(([k, v]) => !removed.has(k) && !removed.has(v)));
  return { ...tree, nodes, preferred, currentId: removed.has(tree.currentId) ? parent.id : tree.currentId };
}
