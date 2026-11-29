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

/** Petite variation aléatoire (±amount) pour que deux coups ne sonnent jamais exactement pareil. */
const jitter = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** Bruit blanc court, partagé entre tous les sons (créé une seule fois par contexte audio). */
let noiseBuffer: AudioBuffer | null = null;
function noise(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer?.sampleRate === ctx.sampleRate) return noiseBuffer;
  const size = Math.floor(ctx.sampleRate * 0.25);
  noiseBuffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

/** Sortie commune : un limiteur évite la saturation quand plusieurs sons se superposent (prise, échec…). */
const outputs = new WeakMap<AudioContext, AudioNode>();
function output(ctx: AudioContext): AudioNode {
  let node = outputs.get(ctx);
  if (!node) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 4;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    // Gain de compensation : le limiteur baisse le niveau, on le remonte après.
    const makeup = ctx.createGain();
    makeup.gain.value = 1.8;
    limiter.connect(makeup).connect(ctx.destination);
    node = limiter;
    outputs.set(ctx, node);
  }
  return node;
}

/** Une résonance amortie : une sinusoïde qui s'éteint très vite, comme une vibration du bois. */
function mode(ctx: AudioContext, out: AudioNode, at: number, frequency: number, gain: number, decay: number) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.frequency.value = frequency;
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(gain, at + 0.0015);
  env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + decay + 0.02);
}

interface ImpactOptions {
  /** Hauteur globale : plus haut = pièce plus légère / bois plus dur. */
  pitch?: number;
  volume?: number;
  /** Part du claquement (bruit filtré) par rapport aux résonances. */
  click?: number;
  /** Durée de résonance du bois, en secondes. */
  ring?: number;
}

/**
 * Impact d'une pièce en bois (base feutrée) sur un plateau en bois, par synthèse modale :
 * un claquement très bref (bruit filtré) + quelques résonances inharmoniques du plateau.
 */
function impact(ctx: AudioContext, at: number, { pitch = 1, volume = 0.55, click = 0.5, ring = 0.07 }: ImpactOptions = {}) {
  const p = pitch * jitter(0.04);
  const out = ctx.createGain();
  out.gain.value = volume * jitter(0.08);
  // Coupe les aigus durs : le feutre sous la pièce adoucit le contact.
  const tone = ctx.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 5200 * p;
  out.connect(tone).connect(output(ctx));

  // Résonances du plateau (rapports inharmoniques typiques d'une plaque de bois).
  const body = 420 * p;
  mode(ctx, out, at, body, 0.55, ring * 1.3);
  mode(ctx, out, at, body * 1.63, 0.38, ring);
  mode(ctx, out, at, body * 2.71, 0.24, ring * 0.7);
  mode(ctx, out, at, body * 4.12, 0.12, ring * 0.45);
  // Le « poc » sourd de la pièce elle-même.
  mode(ctx, out, at, 170 * p, 0.5, ring * 0.9);

  // Claquement : bruit passe-bande de quelques millisecondes.
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 2400 * p;
  band.Q.value = 0.9;
  const env = ctx.createGain();
  env.gain.setValueAtTime(click, at);
  env.gain.exponentialRampToValueAtTime(0.0001, at + 0.018);
  src.connect(band).connect(env).connect(out);
  src.start(at);
  src.stop(at + 0.03);
}

/** Note de cloche (fondamentale + partiels), pour l'échec, la promotion et la fin de partie. */
function bell(ctx: AudioContext, at: number, frequency: number, { volume = 0.12, length = 1.2 } = {}) {
  const out = ctx.createGain();
  out.gain.value = volume;
  out.connect(output(ctx));
  [
    [1, 1, 1],
    [2, 0.35, 0.6],
    [3.01, 0.12, 0.4],
    [4.2, 0.06, 0.25],
  ].forEach(([ratio, gain, decay]) => {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency * ratio;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain, at + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length * decay);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + length * decay + 0.05);
  });
}

const SOUNDS: Record<FeedbackKind, (ctx: AudioContext, t: number) => void> = {
  move: (ctx, t) => impact(ctx, t),
  // Prise : la pièce frappe plus fort et plus sec, puis la pièce prise est posée à côté.
  capture: (ctx, t) => {
    impact(ctx, t, { pitch: 1.18, volume: 0.75, click: 0.9, ring: 0.06 });
    impact(ctx, t + 0.05, { pitch: 0.9, volume: 0.22, click: 0.3, ring: 0.05 });
  },
  // Roque : le roi puis la tour, deux contacts rapprochés.
  castle: (ctx, t) => {
    impact(ctx, t, { volume: 0.5 });
    impact(ctx, t + 0.13, { pitch: 1.1, volume: 0.45 });
  },
  // Échec : un contact plus appuyé et une petite note d'alerte aiguë.
  check: (ctx, t) => {
    impact(ctx, t, { pitch: 1.08, volume: 0.65, click: 0.7 });
    bell(ctx, t + 0.03, 1174.66, { volume: 0.07, length: 0.45 });
    bell(ctx, t + 0.11, 1567.98, { volume: 0.06, length: 0.5 });
  },
  promote: (ctx, t) => {
    impact(ctx, t);
    [783.99, 987.77, 1174.66].forEach((f, i) => bell(ctx, t + 0.06 + i * 0.07, f, { volume: 0.07, length: 0.6 }));
  },
  // Mat : accord majeur lumineux, en arpège.
  mate: (ctx, t) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(ctx, t + 0.1 + i * 0.09, f, { volume: 0.14, length: 1.6 }));
  },
  // Nulle (pat, répétition…) : deux notes neutres.
  end: (ctx, t) => {
    bell(ctx, t + 0.1, 587.33, { volume: 0.1, length: 1.2 });
    bell(ctx, t + 0.28, 523.25, { volume: 0.1, length: 1.4 });
  },
  // Coup illégal : un « bonk » sourd et bref.
  illegal: (ctx, t) => impact(ctx, t, { pitch: 0.55, volume: 0.35, click: 0.1, ring: 0.05 }),
};

/** Motifs de vibration (millisecondes), ignorés si l'appareil ne vibre pas. */
const VIBRATIONS: Record<FeedbackKind, number | number[]> = {
  move: 12,
  capture: [22, 30, 22],
  castle: [12, 45, 12],
  check: [40, 40, 40],
  promote: [15, 30, 15, 30, 35],
  mate: [60, 50, 60, 50, 160],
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

/** Type de retour sonore d'un coup ; `gameOver` ajoute le son de fin de partie (mat ou nulle). */
export function feedbackForMove(move: Move, gameOver: boolean): FeedbackKind[] {
  const mate = move.san.includes("#");
  let kind: FeedbackKind = "move";
  if (move.san.includes("+")) kind = "check";
  else if (move.promotion) kind = "promote";
  else if (move.isKingsideCastle() || move.isQueensideCastle()) kind = "castle";
  else if (move.captured) kind = "capture";
  if (!gameOver) return [kind];
  return [kind, mate ? "mate" : "end"];
}
