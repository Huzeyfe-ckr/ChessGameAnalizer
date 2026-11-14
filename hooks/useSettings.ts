"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Settings } from "@/types/chess";

const STORAGE_KEY = "chess-analyzer-settings";
const DEFAULTS: Settings = { sound: true, vibration: true, suggestions: true };

let cache: Settings = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();

function read(): Settings {
  if (!loaded) {
    loaded = true;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) cache = { ...DEFAULTS, ...JSON.parse(raw) };
    } catch {
      // Stockage indisponible (navigation privée…) : on garde les réglages par défaut.
    }
  }
  return cache;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Réglages de l'utilisateur (son, vibrations, suggestions), mémorisés dans le navigateur. */
export function useSettings() {
  const settings = useSyncExternalStore(subscribe, read, () => DEFAULTS);

  const toggle = useCallback((key: keyof Settings) => {
    cache = { ...read(), [key]: !read()[key] };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
    } catch {
      // Sans stockage, le réglage vaut seulement pour cette visite.
    }
    listeners.forEach((l) => l());
  }, []);

  return { settings, toggle };
}
