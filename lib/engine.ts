import { mateToCp } from "@/lib/analysis";

export interface RawEval {
  cp: number;
  mate: number | null;
  best: string | null;
  pv: string[];
  /** Score du deuxième meilleur coup, du point de vue des Blancs. */
  secondCp: number | null;
}

interface InfoLine {
  type: string;
  value: number;
  pv: string[];
}

/** Profondeur à partir de laquelle une évaluation provisoire est assez fiable pour être affichée. */
const MIN_PROGRESS_DEPTH = 8;

/** Délai maximal pour télécharger et démarrer le moteur (fichier WASM d'environ 2 Mo). */
const STARTUP_TIMEOUT_MS = 30_000;

/**
 * Stockfish 19 « lite single-threaded » (stockfish.js de Nathan Rugg / Chess.com, GPLv3).
 * Le fichier .wasm doit se trouver à côté du .js, sous le même nom.
 */
const ENGINE_URL = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/stockfish/stockfish.js`;

/** Petit client UCI autour de Stockfish lancé dans un Web Worker. */
export class StockfishEngine {
  private worker: Worker;
  private listener: ((line: string) => void) | null = null;
  /** Rejette l'opération en cours si le worker plante. */
  private fail: ((error: Error) => void) | null = null;
  /** Erreur fatale : une fois le moteur cassé, toute nouvelle analyse échoue immédiatement. */
  private broken: Error | null = null;
  private ready: Promise<void>;

  constructor() {
    this.worker = new Worker(ENGINE_URL);
    this.worker.onmessage = (e: MessageEvent) => this.listener?.(String(e.data));
    // Fichier introuvable (404), WASM invalide ou plantage du moteur : erreurs asynchrones du worker.
    this.worker.onerror = (e: ErrorEvent) => {
      e.preventDefault();
      this.crash(new Error(e.message || "le moteur s’est arrêté de façon inattendue"));
    };
    this.worker.onmessageerror = () => this.crash(new Error("message illisible reçu du moteur"));
    // Un .wasm manquant fait échouer le worker en silence (promesse rejetée côté worker, pas d'« error ») :
    // on le vérifie nous-mêmes pour ne pas attendre la fin du délai de démarrage.
    fetch(ENGINE_URL.replace(/\.js$/, ".wasm"), { method: "HEAD" })
      .then((res) => {
        if (!res.ok) this.crash(new Error(`fichier du moteur introuvable (HTTP ${res.status})`));
      })
      .catch(() => {
        // Réseau indisponible pour cette vérification : le délai de démarrage prendra le relais.
      });

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("le moteur met trop de temps à démarrer")), STARTUP_TIMEOUT_MS);
    });
    const startup = this.command("uci", (l) => l === "uciok").then(() => {
      this.worker.postMessage("setoption name Hash value 32");
      // Deux lignes : la seconde sert à repérer les « seuls bons coups ».
      this.worker.postMessage("setoption name MultiPV value 2");
      return this.command("isready", (l) => l === "readyok");
    });
    this.ready = Promise.race([startup, timeout])
      .catch((error: Error) => {
        this.crash(error);
        throw error;
      })
      .finally(() => clearTimeout(timer));
    // Évite un « unhandled rejection » si aucune analyse n'est demandée.
    this.ready.catch(() => {});
  }

  private crash(error: Error) {
    if (this.broken) return;
    this.broken = error;
    this.listener = null;
    const fail = this.fail;
    this.fail = null;
    fail?.(error);
    this.worker.terminate();
  }

  /** Envoie une commande et attend la ligne qui la termine ; rejette si le moteur plante entre-temps. */
  private waitFor(send: () => void, onLine: (line: string, done: () => void) => void): Promise<void> {
    if (this.broken) return Promise.reject(this.broken);
    return new Promise((resolve, reject) => {
      const done = () => {
        this.listener = null;
        this.fail = null;
        resolve();
      };
      this.fail = reject;
      this.listener = (line) => onLine(line, done);
      send();
    });
  }

  private command(cmd: string, isDone: (line: string) => boolean): Promise<void> {
    return this.waitFor(
      () => this.worker.postMessage(cmd),
      (line, done) => {
        if (isDone(line)) done();
      },
    );
  }

  /**
   * Analyse une position. Une seule analyse à la fois : l'appelant attend la fin avant d'en lancer une autre.
   * `onProgress` reçoit une évaluation provisoire à chaque profondeur terminée, pour un affichage immédiat.
   * Rejette si le moteur n'a pas pu démarrer ou s'il plante pendant l'analyse.
   */
  async analyse(fen: string, depth: number, onProgress?: (partial: RawEval) => void): Promise<RawEval> {
    await this.ready;
    // Stockfish donne le score du point de vue du trait : on le ramène aux Blancs.
    const sign = fen.split(" ")[1] === "w" ? 1 : -1;
    const lines: Record<number, InfoLine> = {};
    let best: string | null = null;

    const toWhite = (info: InfoLine | undefined) => {
      if (!info) return null;
      if (info.type === "cp") return { cp: info.value * sign, mate: null };
      const mate = info.value * sign;
      return { cp: mateToCp(mate), mate };
    };
    const snapshot = (bestMove: string | null): RawEval => {
      const first = toWhite(lines[1]);
      return {
        cp: first?.cp ?? 0,
        mate: first?.mate ?? null,
        best: bestMove && bestMove !== "(none)" ? bestMove : null,
        pv: lines[1]?.pv ?? [],
        secondCp: toWhite(lines[2])?.cp ?? null,
      };
    };

    await this.waitFor(
      () => {
        this.worker.postMessage(`position fen ${fen}`);
        this.worker.postMessage(`go depth ${depth}`);
      },
      (line, done) => {
        if (line.startsWith("info") && line.includes(" score ") && !/lowerbound|upperbound/.test(line)) {
          const score = line.match(/score (cp|mate) (-?\d+)/);
          const pv = line.match(/ pv (.+)$/);
          const index = parseInt(line.match(/ multipv (\d+)/)?.[1] ?? "1", 10);
          const reached = parseInt(line.match(/ depth (\d+)/)?.[1] ?? "0", 10);
          if (!score) return;
          lines[index] = { type: score[1], value: parseInt(score[2], 10), pv: pv ? pv[1].split(" ") : [] };
          if (onProgress && index === 1 && reached >= MIN_PROGRESS_DEPTH && reached < depth) {
            onProgress(snapshot(lines[1].pv[0] ?? null));
          }
        } else if (line.startsWith("bestmove")) {
          best = line.split(" ")[1] ?? null;
          done();
        }
      },
    );

    return snapshot(best);
  }

  stop() {
    if (!this.broken) this.worker.postMessage("stop");
  }

  terminate() {
    this.crash(new Error("moteur arrêté"));
  }
}
