import { Icon, type IconName } from "@/components/ui/Icon";

interface ToggleButtonProps {
  label: string;
  icon: IconName;
  pressed: boolean;
  onToggle: () => void;
  disabled?: boolean;
}

/** Bouton à deux états (réglage activé / désactivé). */
export function ToggleButton({ label, icon, pressed, onToggle, disabled }: ToggleButtonProps) {
  const state = disabled ? "indisponible sur cet appareil" : pressed ? "activé" : "désactivé";
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      title={`${label} : ${state}`}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex size-9 items-center justify-center rounded-lg border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-35 ${
        pressed
          ? "border-gold/50 bg-gold/15 text-gold"
          : "border-line bg-transparent text-muted hover:bg-surface-2 hover:text-ink"
      }`}
    >
      <Icon name={icon} />
    </button>
  );
}
