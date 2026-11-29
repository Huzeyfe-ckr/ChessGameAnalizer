import type { Color } from "@/types/chess";

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/pieces/cburnett`;

/** Fichier SVG d'une pièce (jeu « cburnett » de Colin M.L. Burnett, GPLv2+). */
export const pieceSrc = (type: string, color: Color) => `${BASE}/${color}${type.toUpperCase()}.svg`;

/** Image d'une pièce : décorative, le nom de la case porte déjà l'information pour les lecteurs d'écran. */
export function PieceImage({ type, color, className = "" }: { type: string; color: Color; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- export statique : pas d'optimisation d'image Next
    <img src={pieceSrc(type, color)} alt="" aria-hidden="true" draggable={false} className={`select-none ${className}`} />
  );
}
