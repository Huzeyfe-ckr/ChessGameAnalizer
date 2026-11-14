import { Chess } from "chess.js";

/**
 * Petit livre d'ouvertures : les coups joués dans ces lignes sont classés « Théorique ».
 * Les lignes vont de la plus générale à la plus précise.
 */
const LINES: [name: string, moves: string][] = [
  ["Ouverture du pion roi", "e4"],
  ["Ouverture du pion dame", "d4"],
  ["Ouverture anglaise", "c4"],
  ["Ouverture Réti", "Nf3"],
  ["Ouverture Bird", "f4"],
  ["Ouverture Larsen", "b3"],
  ["Fianchetto roi", "g3"],

  ["Partie ouverte", "e4 e5"],
  ["Ouverture du cavalier roi", "e4 e5 Nf3"],
  ["Ouverture du cavalier roi", "e4 e5 Nf3 Nc6"],
  ["Partie espagnole (Ruy Lopez)", "e4 e5 Nf3 Nc6 Bb5"],
  ["Espagnole, défense Morphy", "e4 e5 Nf3 Nc6 Bb5 a6"],
  ["Espagnole, défense Morphy", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7"],
  ["Espagnole fermée", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O"],
  ["Espagnole ouverte", "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4"],
  ["Espagnole, variante d’échange", "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6"],
  ["Espagnole, défense berlinoise", "e4 e5 Nf3 Nc6 Bb5 Nf6"],
  ["Espagnole, mur de Berlin", "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8"],
  ["Partie italienne", "e4 e5 Nf3 Nc6 Bc4"],
  ["Italienne, Giuoco Piano", "e4 e5 Nf3 Nc6 Bc4 Bc5"],
  ["Italienne, Giuoco Pianissimo", "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6"],
  ["Gambit Evans", "e4 e5 Nf3 Nc6 Bc4 Bc5 b4"],
  ["Défense des deux cavaliers", "e4 e5 Nf3 Nc6 Bc4 Nf6"],
  ["Deux cavaliers, ligne principale", "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5"],
  ["Partie écossaise", "e4 e5 Nf3 Nc6 d4 exd4 Nxd4"],
  ["Partie des trois cavaliers", "e4 e5 Nf3 Nc6 Nc3"],
  ["Partie des quatre cavaliers", "e4 e5 Nf3 Nc6 Nc3 Nf6"],
  ["Défense Petrov", "e4 e5 Nf3 Nf6"],
  ["Défense Petrov, variante classique", "e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4"],
  ["Défense Philidor", "e4 e5 Nf3 d6"],
  ["Défense Philidor", "e4 e5 Nf3 d6 d4"],
  ["Gambit du roi", "e4 e5 f4"],
  ["Gambit du roi accepté", "e4 e5 f4 exf4"],
  ["Partie viennoise", "e4 e5 Nc3"],
  ["Ouverture du fou", "e4 e5 Bc4"],
  ["Partie du centre", "e4 e5 d4 exd4 Qxd4"],

  ["Défense sicilienne", "e4 c5"],
  ["Défense sicilienne", "e4 c5 Nf3"],
  ["Défense sicilienne", "e4 c5 Nf3 d6"],
  ["Sicilienne ouverte", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3"],
  ["Sicilienne Najdorf", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6"],
  ["Sicilienne Dragon", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6"],
  ["Sicilienne classique", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6"],
  ["Sicilienne Scheveningue", "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6"],
  ["Défense sicilienne", "e4 c5 Nf3 Nc6"],
  ["Sicilienne ouverte", "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4"],
  ["Sicilienne Svechnikov", "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5"],
  ["Sicilienne, Dragon accéléré", "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6"],
  ["Sicilienne Rossolimo", "e4 c5 Nf3 Nc6 Bb5"],
  ["Défense sicilienne", "e4 c5 Nf3 e6"],
  ["Sicilienne Kan", "e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6"],
  ["Sicilienne Taïmanov", "e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6"],
  ["Sicilienne fermée", "e4 c5 Nc3"],
  ["Sicilienne Alapine", "e4 c5 c3"],
  ["Gambit Smith-Morra", "e4 c5 d4 cxd4 c3"],

  ["Défense française", "e4 e6"],
  ["Défense française", "e4 e6 d4 d5"],
  ["Française, variante d’avance", "e4 e6 d4 d5 e5"],
  ["Française, variante d’avance", "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6"],
  ["Française, variante d’échange", "e4 e6 d4 d5 exd5 exd5"],
  ["Défense française", "e4 e6 d4 d5 Nc3"],
  ["Française Winawer", "e4 e6 d4 d5 Nc3 Bb4"],
  ["Française classique", "e4 e6 d4 d5 Nc3 Nf6"],
  ["Française Tarrasch", "e4 e6 d4 d5 Nd2"],

  ["Défense Caro-Kann", "e4 c6"],
  ["Défense Caro-Kann", "e4 c6 d4 d5"],
  ["Caro-Kann, variante d’avance", "e4 c6 d4 d5 e5 Bf5"],
  ["Caro-Kann classique", "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5"],
  ["Caro-Kann, variante d’échange", "e4 c6 d4 d5 exd5 cxd5"],

  ["Défense scandinave", "e4 d5"],
  ["Défense scandinave", "e4 d5 exd5 Qxd5 Nc3 Qa5"],
  ["Scandinave moderne", "e4 d5 exd5 Nf6"],
  ["Défense Pirc", "e4 d6"],
  ["Défense Pirc", "e4 d6 d4 Nf6 Nc3 g6"],
  ["Défense moderne", "e4 g6"],
  ["Défense moderne", "e4 g6 d4 Bg7"],
  ["Défense Alekhine", "e4 Nf6"],
  ["Défense Alekhine", "e4 Nf6 e5 Nd5 d4 d6"],
  ["Défense Nimzowitsch", "e4 Nc6"],
  ["Défense Owen", "e4 b6"],

  ["Partie fermée", "d4 d5"],
  ["Gambit dame", "d4 d5 c4"],
  ["Gambit dame accepté", "d4 d5 c4 dxc4"],
  ["Gambit dame refusé", "d4 d5 c4 e6"],
  ["Gambit dame refusé", "d4 d5 c4 e6 Nc3 Nf6"],
  ["Gambit dame refusé, défense orthodoxe", "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3"],
  ["Défense slave", "d4 d5 c4 c6"],
  ["Défense slave", "d4 d5 c4 c6 Nf3 Nf6 Nc3"],
  ["Défense semi-slave", "d4 d5 c4 c6 Nf3 Nf6 Nc3 e6"],
  ["Slave, ligne principale", "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4"],
  ["Contre-gambit Albin", "d4 d5 c4 e5"],
  ["Système de Londres", "d4 d5 Bf4"],
  ["Partie fermée", "d4 d5 Nf3 Nf6"],
  ["Système de Londres", "d4 d5 Nf3 Nf6 Bf4"],
  ["Gambit Blackmar-Diemer", "d4 d5 e4 dxe4 Nc3"],

  ["Défense indienne", "d4 Nf6"],
  ["Défense indienne", "d4 Nf6 c4"],
  ["Défense indienne", "d4 Nf6 c4 e6"],
  ["Défense indienne", "d4 Nf6 c4 e6 Nc3"],
  ["Défense nimzo-indienne", "d4 Nf6 c4 e6 Nc3 Bb4"],
  ["Défense indienne", "d4 Nf6 c4 e6 Nf3"],
  ["Défense ouest-indienne", "d4 Nf6 c4 e6 Nf3 b6"],
  ["Défense bogo-indienne", "d4 Nf6 c4 e6 Nf3 Bb4+"],
  ["Ouverture catalane", "d4 Nf6 c4 e6 g3 d5"],
  ["Défense est-indienne", "d4 Nf6 c4 g6"],
  ["Défense est-indienne", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6"],
  ["Est-indienne, variante classique", "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5"],
  ["Défense Grünfeld", "d4 Nf6 c4 g6 Nc3 d5"],
  ["Grünfeld, variante d’échange", "d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7"],
  ["Défense Benoni", "d4 Nf6 c4 c5 d5"],
  ["Gambit Benko", "d4 Nf6 c4 c5 d5 b5"],
  ["Gambit de Budapest", "d4 Nf6 c4 e5"],
  ["Attaque Trompowsky", "d4 Nf6 Bg5"],
  ["Système de Londres", "d4 Nf6 Bf4"],
  ["Défense indienne", "d4 Nf6 Nf3"],
  ["Défense hollandaise", "d4 f5"],

  ["Anglaise, sicilienne inversée", "c4 e5"],
  ["Anglaise symétrique", "c4 c5"],
  ["Ouverture anglaise", "c4 Nf6"],
  ["Ouverture anglaise", "c4 e6"],
  ["Ouverture Réti", "Nf3 d5"],
  ["Ouverture Réti", "Nf3 d5 c4"],
  ["Attaque est-indienne", "Nf3 d5 g3"],
  ["Ouverture Réti", "Nf3 Nf6"],
];

/** Clé d'une position : placement, trait, roques, prise en passant (sans les compteurs). */
const positionKey = (fen: string) => fen.split(" ").slice(0, 4).join(" ");

let book: Map<string, string> | null = null;

function getBook(): Map<string, string> {
  if (book) return book;
  book = new Map();
  for (const [name, moves] of LINES) {
    const game = new Chess();
    const sans = moves.split(" ");
    try {
      sans.forEach((san, i) => {
        game.move(san);
        const key = positionKey(game.fen());
        // Le nom d'une ligne s'applique à sa position finale ; les positions de passage gardent le nom déjà connu.
        if (i === sans.length - 1 || !book!.has(key)) book!.set(key, name);
      });
    } catch {
      // Ligne mal saisie : on l'ignore plutôt que de casser l'analyse.
    }
  }
  return book;
}

/** Nom de l'ouverture si la position fait partie du livre, sinon null. */
export function openingName(fen: string): string | null {
  return getBook().get(positionKey(fen)) ?? null;
}
