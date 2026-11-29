"use client";

import { Component, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import dynamic from "next/dynamic";

// Three.js n'existe que côté navigateur : on désactive le rendu serveur de la scène.
const ChessScene = dynamic(() => import("@/components/three/ChessScene"), {
  ssr: false,
  loading: () => null,
});

/**
 * Si la scène 3D plante (modèle introuvable, contexte WebGL perdu…), on l'abandonne sans rien afficher :
 * le reste de la page, et surtout l'analyseur, doit continuer à fonctionner.
 */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("Scène 3D désactivée :", error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

let webgl: boolean | null = null;

/** Testé une seule fois : useSyncExternalStore relit la valeur à chaque rendu. */
function webglAvailable(): boolean {
  if (webgl === null) {
    try {
      const canvas = document.createElement("canvas");
      webgl = !!(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

const noSubscribe = () => () => {};

function subscribeMedia(query: string) {
  return (onChange: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  };
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const LOW_POWER = "(max-width: 767px), (pointer: coarse)";
const subscribeReduced = subscribeMedia(REDUCED_MOTION);
const subscribeLowPower = subscribeMedia(LOW_POWER);

export function Hero() {
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  const canRender = useSyncExternalStore(noSubscribe, webglAvailable, () => false);
  const reducedMotion = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED_MOTION).matches, () => false);
  const lowPower = useSyncExternalStore(subscribeLowPower, () => window.matchMedia(LOW_POWER).matches, () => false);

  // La scène ne se dessine que lorsqu'elle est visible : hors écran, elle laisse le processeur à Stockfish.
  const sectionRef = useRef<HTMLElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(true);
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(section);
    const onVisibility = () => setTabVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <section ref={sectionRef} className="relative h-[100svh] min-h-[640px] overflow-hidden bg-[#14110e]">
      {/* Scène 3D, purement décorative : son absence ne doit jamais masquer le texte. */}
      {canRender && (
        <div className={`absolute inset-0 transition-opacity duration-[1600ms] ${ready ? "opacity-100" : "opacity-0"}`} aria-hidden="true">
          <SceneBoundary>
            <ChessScene onReady={onReady} active={onScreen && tabVisible} reducedMotion={reducedMotion} lowPower={lowPower} />
          </SceneBoundary>
        </div>
      )}

      {/* Dégradés pour la lisibilité du texte et la transition vers la page */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[55%] bg-gradient-to-b from-[#14110e] via-[#14110e]/70 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-background to-transparent" />

      {/* Contenu centré : animé en CSS, visible même sans JavaScript ni WebGL */}
      <div className="pointer-events-none relative z-10 flex h-full flex-col items-center px-5 pt-[15vh] text-center sm:pt-[12vh]">
        <span className="hero-in text-[11px] font-semibold uppercase tracking-[0.42em] text-[#d9c7a8]/80 [animation-delay:200ms]">
          Analyse d’échecs · Stockfish
        </span>

        <h1 className="hero-in mt-6 max-w-4xl font-display text-[2.6rem] font-medium leading-[1.02] tracking-tight text-[#f3ece0] [animation-delay:300ms] sm:text-7xl lg:text-[5rem]">
          Chaque coup,
          <br />
          <em className="font-normal italic text-[#e8b889]">enfin compris.</em>
        </h1>

        <p className="hero-in mt-6 max-w-4xl text-[16px] font-bold leading-relaxed text-white [animation-delay:500ms] sm:text-base">
          Colle ta partie chess.com. Stockfish évalue chaque coup, repère tes gaffes et te montre le meilleur
          coup. Gratuitement, sans abonnement.
        </p>
      </div>
    </section>
  );
}
