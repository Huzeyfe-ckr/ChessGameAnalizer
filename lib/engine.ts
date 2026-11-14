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

const ENGINE_URL = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/stockfish/stockfish.js`;

/** Petit client UCI autour de Stockfish lancé dans un Web Worker. */
export class StockfishEngine {
  private worker: Worker;
  private listener: ((line: string) => void) | null = null;
  private ready: Promise<void>;

  constructor() {
    this.worker = new Worker(ENGINE_URL);
    this.worker.onmessage = (e: MessageEvent) => this.listener?.(String(e.data));
    this.ready = this.command("uci", (l) => l === "uciok").then(() => {
      this.worker.postMessage("setoption name Hash value 16");
      // Deux lignes : la seconde sert à repérer les « seuls bons coups ».
      this.worker.postMessage("setoption name MultiPV value 2");
      return this.command("isready", (l) => l === "readyok");
    });
  }

  private command(cmd: string, isDone: (line: string) => boolean): Promise<void> {
    return new Promise((resolve) => {
      this.listener = (line) => {
        if (isDone(line)) {
          this.listener = null;
          resolve();
        }
      };
      this.worker.postMessage(cmd);
    });
  }

  /**
   * Analyse une position. Une seule analyse à la fois : l'appelant attend la fin avant d'en lancer une autre.
   * `onProgress` reçoit une évaluation provisoire à chaque profondeur terminée, pour un affichage immédiat.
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

    await new Promise<void>((resolve) => {
      this.listener = (line) => {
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
          this.listener = null;
          resolve();
        }
      };
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go depth ${depth}`);
    });

    return snapshot(best);
  }

  stop() {
    this.worker.postMessage("stop");
  }

  terminate() {
    this.worker.terminate();
  }
}
