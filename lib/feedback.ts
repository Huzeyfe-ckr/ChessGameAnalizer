import type { Move } from "chess.js";
import type { FeedbackKind, Settings } from "@/types/chess";

/* --------------------------------------------------------------------------
   Sons : tout est synthétisé avec Web Audio, aucun fichier audio à charger.
   -------------------------------------------------------------------------- */

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    return context;
  } catch {
    return null;
  }
}

/** À appeler lors d'un geste de l'utilisateur : les navigateurs bloquent le son avant. */
export function unlockAudio() {
  audio();
}

/** Bruit sec d'une pièce posée sur le bois : un « toc » grave + un souffle très court. */
function knock(ctx: AudioContext, at: number, { pitch = 190, volume = 0.5, noise = 0.25, length = 0.09 } = {}) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(pitch, at);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.45, at + length);
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);

  const size = Math.floor(ctx.sampleRate * 0.03);
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size);
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const noiseGain = ctx.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.value = 1800;
  noiseGain.gain.value = noise;
  source.connect(filter).connect(noiseGain).connect(ctx.destination);
  source.start(at);
}

/** Note douce avec une décroissance, pour les échecs, promotions et fins de partie. */
function tone(ctx: AudioContext, at: number, frequency: number, length = 0.25, volume = 0.18, type: OscillatorType = "triangle") {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, at + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

const SOUNDS: Record<FeedbackKind, (ctx: AudioContext, t: number) => void> = {
  move: (ctx, t) => knock(ctx, t),
  capture: (ctx, t) => {
    knock(ctx, t, { pitch: 150, volume: 0.6, noise: 0.6 });
    knock(ctx, t + 0.045, { pitch: 110, volume: 0.35, noise: 0.3 });
  },
  castle: (ctx, t) => {
    knock(ctx, t);
    knock(ctx, t + 0.11, { pitch: 230 });
  },
  check: (ctx, t) => {
    knock(ctx, t);
    tone(ctx, t + 0.02, 880, 0.22);
    tone(ctx, t + 0.02, 1318.5, 0.18, 0.08);
  },
  promote: (ctx, t) => {
    knock(ctx, t);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(ctx, t + 0.05 + i * 0.07, f, 0.22, 0.14));
  },
  end: (ctx, t) => {
    [392, 523.25, 659.25].forEach((f) => tone(ctx, t + 0.12, f, 0.9, 0.12, "sine"));
    tone(ctx, t + 0.42, 783.99, 0.8, 0.1, "sine");
  },
  illegal: (ctx, t) => tone(ctx, t, 140, 0.12, 0.12, "square"),
};

/** Motifs de vibration (millisecondes), ignorés si l'appareil ne vibre pas. */
const VIBRATIONS: Record<FeedbackKind, number | number[]> = {
  move: 12,
  capture: [22, 30, 22],
  castle: [12, 45, 12],
  check: [40, 40, 40],
  promote: [15, 30, 15, 30, 35],
  end: [60, 50, 130],
  illegal: 30,
};

export function vibrationSupported(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
}

/** Joue le son et la vibration d'un évènement, selon les réglages. */
export function feedback(kinds: FeedbackKind[], settings: Pick<Settings, "sound" | "vibration">) {
  if (settings.sound) {
    const ctx = audio();
    if (ctx) {
      let at = ctx.currentTime + 0.01;
      for (const kind of kinds) {
        SOUNDS[kind](ctx, at);
        at += 0.12;
      }
    }
  }
  if (settings.vibration && vibrationSupported()) {
    try {
      navigator.vibrate(VIBRATIONS[kinds[kinds.length - 1]]);
    } catch {
      // Vibration refusée par le navigateur : on continue sans.
    }
  }
}

/** Type de retour sonore d'un coup ; `gameOver` ajoute le son de fin de partie. */
export function feedbackForMove(move: Move, gameOver: boolean): FeedbackKind[] {
  let kind: FeedbackKind = "move";
  if (move.san.includes("+") || move.san.includes("#")) kind = "check";
  else if (move.promotion) kind = "promote";
  else if (move.isKingsideCastle() || move.isQueensideCastle()) kind = "castle";
  else if (move.captured) kind = "capture";
  return gameOver ? [kind, "end"] : [kind];
}
