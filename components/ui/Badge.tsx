import { useId } from "react";
import type { ReactNode } from "react";
import { MOVE_CLASSES } from "@/lib/constants";
import type { MoveClass } from "@/types/chess";

/* Pictogrammes dessinés pour le projet, dans un repère 24 × 24 centré sur la pastille. */
const ICONS: Partial<Record<MoveClass, ReactNode>> = {
  // Étoile à cinq branches, pointes légèrement arrondies.
  best: (
    <path
      d="M12 5.2l2.05 4.3 4.7.6-3.45 3.25.88 4.65L12 15.7l-4.18 2.3.88-4.65L5.25 10.1l4.7-.6z"
      strokeLinejoin="round"
      strokeWidth="1"
      className="fill-white stroke-white"
    />
  ),
  // Pouce levé : manchette + main au pouce dressé.
  excellent: (
    <g className="fill-white">
      <rect x="5.4" y="10.6" width="3" height="7.4" rx="0.8" />
      <path d="M9.4 17.2v-6.1l2.9-4.4c.3-.5.9-.7 1.4-.4.6.3.8 1 .6 1.6l-.9 2.4h3.6c1 0 1.7.9 1.5 1.9l-1 4.1c-.2.8-.9 1.3-1.7 1.3h-5.1c-.7 0-1.3-.6-1.3-1.3z" />
    </g>
  ),
  // Coche.
  good: <path d="M7 12.4l3.2 3.2L17.2 8.6" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="stroke-white" />,
  // Livre ouvert.
  book: (
    <g className="fill-white">
      <path d="M5.6 7.6c2-.6 4.1-.4 5.7.8v9c-1.6-1-3.6-1.2-5.7-.7z" />
      <path d="M18.4 7.6c-2-.6-4.1-.4-5.7.8v9c1.6-1 3.6-1.2 5.7-.7z" />
    </g>
  ),
  // Croix.
  miss: <path d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6" fill="none" strokeWidth="2.6" strokeLinecap="round" className="stroke-white" />,
  // Flèche « coup forcé ».
  forced: (
    <path d="M6.8 12h9.4M12.8 8.4l3.6 3.6-3.6 3.6" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="stroke-white" />
  ),
};

/**
 * Pastille de classification d'un coup, façon revue de partie : un disque coloré, un léger relief
 * et un pictogramme ou un symbole d'annotation (!!, !, ?!, ?, ??).
 * Dessinée en SVG pour rester nette à toutes les tailles (liste, bulle, échiquier).
 */
export function MoveBadge({ cls, className = "size-5" }: { cls: MoveClass; className?: string }) {
  const c = MOVE_CLASSES[cls];
  // Identifiant utilisable dans url(#…) : on retire les caractères spéciaux que React peut générer.
  const shadowId = `badge-shadow-${useId().replace(/[^\w-]/g, "")}`;
  const glyph = ICONS[cls] ?? <Symbol text={c.symbol ?? ""} />;

  return (
    <svg viewBox="0 0 24 24" role="img" aria-label={c.label} className={`shrink-0 ${className}`}>
      <title>{c.label}</title>
      <defs>
        {/* Fine ombre sous le symbole, pour la lisibilité sur les couleurs claires (jaune, vert clair). */}
        <filter id={shadowId} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0.7" stdDeviation="0.35" floodColor="#000" floodOpacity="0.3" />
        </filter>
      </defs>
      {/* Ombre portée sous le disque, puis le disque et un reflet en haut. */}
      <circle cx="12" cy="12.9" r="11" className="fill-black/35" />
      <circle cx="12" cy="12" r="11" style={{ fill: c.color }} />
      <path d="M2.6 9.2A11 11 0 0 1 21.4 9.2C17 7.6 7 7.6 2.6 9.2z" className="fill-white/20" />
      <g filter={`url(#${shadowId})`}>{glyph}</g>
    </svg>
  );
}

function Symbol({ text }: { text: string }) {
  const long = text.length > 1;
  return (
    <text
      x="12"
      y="12.4"
      textAnchor="middle"
      dominantBaseline="central"
      className="fill-white font-sans font-black"
      fontSize={long ? 12 : 15}
      letterSpacing={long ? -1 : 0}
    >
      {text}
    </text>
  );
}
