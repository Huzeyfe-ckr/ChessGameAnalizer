import { MOVE_CLASSES } from "@/lib/constants";
import type { MoveClass } from "@/types/chess";

/**
 * Pastille de classification d'un coup : un carré arrondi coloré avec son symbole.
 * Dessinée en SVG pour rester nette à toutes les tailles (liste, bulle, échiquier).
 */
export function MoveBadge({ cls, className = "size-5" }: { cls: MoveClass; className?: string }) {
  const c = MOVE_CLASSES[cls];
  return (
    <svg viewBox="0 0 24 24" role="img" aria-label={c.label} className={`shrink-0 drop-shadow-sm ${className}`}>
      <title>{c.label}</title>
      <rect x="1" y="1" width="22" height="22" rx="7.5" style={{ fill: c.color }} />
      <path d="M1 8.5A7.5 7.5 0 0 1 8.5 1h7A7.5 7.5 0 0 1 23 8.5V11H1z" className="fill-white/15" />
      {c.symbol === "book" ? (
        <path
          d="M5.5 7.6c2.1-.9 4.4-.8 6.5.6 2.1-1.4 4.4-1.5 6.5-.6v8.9c-2.1-.9-4.4-.8-6.5.6-2.1-1.4-4.4-1.5-6.5-.6zM12 8.2v8.9"
          className="fill-none stroke-cream"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      ) : (
        <text
          x="12"
          y="12.6"
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-cream font-sans font-extrabold"
          fontSize={c.symbol.length > 1 ? 11.5 : 14.5}
          letterSpacing={c.symbol.length > 1 ? -0.8 : 0}
        >
          {c.symbol}
        </text>
      )}
    </svg>
  );
}
