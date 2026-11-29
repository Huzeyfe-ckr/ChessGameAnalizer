# ChessGameAnalizer

Analyse tes parties d'échecs avec **Stockfish**, gratuitement et directement dans le navigateur.
Tu colles le PGN d'une partie chess.com, et l'application évalue chaque coup, repère les erreurs et montre le meilleur coup, sans abonnement et sans serveur.

👉 **Démo : https://huzeyfe-ckr.github.io/ChessGameAnalizer/**

---

## Sommaire

- [Fonctionnalités](#fonctionnalités)
- [Lancer le projet](#lancer-le-projet)
- [Comment fonctionne l'analyse](#comment-fonctionne-lanalyse)
- [Limites connues](#limites-connues)
- [Licence](#licence)

---

## Fonctionnalités

- **Échiquier interactif** : joue les coups au clic, au glisser-déposer ou au clavier, avec coups légaux affichés, roque, prise en passant et choix de la promotion
- **Import d'un PGN chess.com** (les commentaires d'horloge `{[%clk …]}` sont gérés) ou d'une simple liste de coups (`1. e4 e5 2. Nf3 …`)
- **Analyse de chaque position** par Stockfish, avec une profondeur réglable de 10 à 18 ; les positions explorées à la main sont analysées à la volée
- **Badges de classification**, avec les mêmes noms que chess.com : Brillant !!, Excellent !, Meilleur ★, Très bien 👍, Bon ✓, Théorique, Forcé, Imprécision ?!, Manqué ✕, Erreur ?, Gaffe ??
- **Explications en français** pour chaque coup : matériel gagné ou perdu, menace, meilleur coup et suite proposée, variation de l'évaluation
- **Variantes d'entraînement** : depuis n'importe quel coup, joue autre chose pour explorer, puis reviens à la ligne principale (boutons « Réessayer » et « Jouer le meilleur coup »)
- **Suggestions** : flèche du coup conseillé et suite du moteur, activables ou non
- **Sons** (synthétisés, sans fichier audio) et **vibrations** sur mobile pour les coups, prises, échecs, roques, promotions et fins de partie, chacun avec son réglage
- **Précision de chaque joueur** (méthode Lichess), **Elo estimé** pour la partie, et le nombre de coups dans chaque catégorie
- **Barre d'évaluation** et **graphique de la partie** (cliquable pour aller à un coup)
- **Navigation** : boutons et clavier (← →, ↑ ↓, Début, Fin), plateau retournable

## Lancer le projet pour faire vos modifications 

Il faut **Node.js 20.9 ou plus récent**.

```bash
git clone https://github.com/Huzeyfe-ckr/ChessGameAnalizer.git
cd ChessGameAnalizer
npm install
npm run dev
```

Puis ouvre **http://localhost:3000**.

---

## Comment fonctionne l'analyse

### Vue d'ensemble

```
PGN collé
   │
   ▼
lib/pgn.ts ─────────► liste des positions (FEN) + liste des coups
   │
   ▼
hooks/useGameAnalysis.ts : pour chaque position i
   │
   ├── position terminale (mat / pat) ? → évaluation directe, sans moteur
   │
   └── sinon → lib/engine.ts → Stockfish (Web Worker)
                    │
                    └── score + meilleur coup + variante
   │
   ▼
lib/analysis.ts : classification du coup i-1
(comparaison de l'évaluation avant et après le coup)
   │
   ▼
Mise à jour de l'interface (échiquier, liste, graphique, résumé)
```

### 1. Lecture de la partie

`loadGame()` retire les commentaires `{…}` (dont les horloges chess.com) et les annotations `$1`, puis donne le texte à chess.js. Le résultat est la liste des **positions** : la position de départ, puis la position après chaque coup. Pour une partie de N coups, il y a N + 1 positions à analyser.

### 2. Analyse par Stockfish

Stockfish tourne dans un **Web Worker**, un fil d'exécution séparé : l'interface reste fluide pendant l'analyse. Le moteur est **Stockfish 19 « lite single-threaded »** en WebAssembly ([stockfish.js](https://github.com/nmrugg/stockfish.js), fichiers `public/stockfish/stockfish.js` + `stockfish.wasm`, environ 1,9 Mo) : il fonctionne sur n'importe quel hébergement statique, sans en-têtes d'isolation. Si le moteur ne se charge pas ou plante, un message s'affiche avec un bouton « Réessayer ». La communication passe par le protocole **UCI** :

```
→ uci                         ← uciok
→ isready                     ← readyok
→ position fen <FEN>
→ go depth 14
                              ← info depth 14 score cp 35 ... pv e2e4 e7e5 ...
                              ← bestmove e2e4
```

Pour chaque position, on garde :
- **le score** : en centipions (`cp 35` = +0,35 pion) ou en mat (`mate 3` = mat en 3) ;
- **le meilleur coup** (`bestmove`) ;
- **la variante principale** (`pv`), convertie en notation lisible (`Nf3 Nc6 Bb5…`).

Stockfish donne le score du point de vue **du joueur qui a le trait**. `engine.ts` le ramène toujours au point de vue **des Blancs**, pour pouvoir comparer les positions entre elles.

### 3. Probabilité de gain

Un écart en centipions n'a pas le même poids partout : passer de 0 à +2 change la partie, passer de +8 à +10 ne change rien. On convertit donc chaque score en **probabilité de gain** (entre 0 et 100 %), avec la formule utilisée par Lichess :

```
gain% = 50 + 50 × (2 / (1 + e^(−0.00368208 × cp)) − 1)
```

| Score | Probabilité de gain des Blancs |
|---|---|
| 0,00 | 50 % |
| +1,00 | ~68 % |
| +3,00 | ~90 % |
| Mat pour les Blancs | ~100 % |

### 4. Classification d'un coup

Pour un coup joué, on compare la probabilité de gain **du joueur qui a joué** avant et après son coup. La différence s'appelle la **perte** (`delta`).

| Règle (dans l'ordre) | Classification |
|---|---|
| Position du livre d'ouvertures | Théorique |
| Un seul coup légal possible | Forcé → |
| Meilleur coup (ou perte < 2 %) qui sacrifie une pièce, sans se retrouver perdant | Brillant !! |
| Coup de Stockfish alors que le 2ᵉ choix faisait perdre au moins 12 % | Excellent ! |
| Le coup joué est celui de Stockfish, ou il donne mat | Meilleur ★ |
| Perte < 2 % | Très bien 👍 |
| Perte < 5 % | Bon ✓ |
| Perte < 10 % | Imprécision ?! |
| L'adversaire venait de se tromper (perte ≥ 10 %) et l'occasion n'est pas saisie | Manqué ✕ |
| Perte < 20 % | Erreur ? |
| Perte ≥ 20 % | Gaffe ?? |

Exemple : avant ton coup tu as 70 % de chances de gagner, après tu n'en as plus que 45 %. La perte est de 25 %, donc c'est une **Gaffe**.

### 5. Précision

Chaque coup reçoit une précision entre 0 et 100, à partir de sa perte (formule Lichess) :

```
précision = 103.1668 × e^(−0.04354 × perte) − 3.1669 + 1
```

Un coup sans perte vaut 100 (le « + 1 » est le bonus d'incertitude de Lichess). La précision d'un joueur suit la méthode de Lichess (`lib/rating.ts`) : la moyenne de ses coups **pondérée par la volatilité** de la position (une erreur dans une position tendue compte davantage), combinée à la **moyenne harmonique**, qui punit fortement les gaffes.

L'**Elo estimé** convertit cette précision en ordre de grandeur, à l'aide d'une table indicative. Il n'est affiché qu'une fois toute la partie analysée, et seulement si chaque joueur a joué au moins 10 coups.

### 6. Profondeur d'analyse

La profondeur est le nombre de demi-coups que Stockfish calcule à l'avance. Plus elle est grande, plus l'analyse est fiable, mais plus elle est lente :

| Profondeur | Temps par position (environ) | Usage |
|---|---|---|
| 10 | < 0,5 s | Aperçu rapide |
| 14 | ~1 s | Bon compromis (par défaut) |
| 18 | plusieurs secondes | Analyse fine |

---


## Limites connues

- **Moteur « lite »** : Stockfish 19 avec un petit réseau de neurones, très fort mais un peu moins que la version complète (≈ 94 Mo, trop lourde pour une page web)
- **Pas de livre d'ouvertures** : les premiers coups peuvent être classés de façon un peu bruitée
- **Précision et Elo estimé** : calculés avec la méthode publique de Lichess. chess.com utilise ses propres formules (CAPS², « Game Rating »), non publiées, avec un autre moteur et une autre profondeur : les chiffres ne peuvent pas être identiques
- **3D** : sur petit écran ou écran tactile, la scène est allégée (pas de flou de profondeur) ; elle se met en pause hors écran et devient fixe avec « réduire les animations »

## Licence

Ce projet est distribué sous licence **GPL-3.0** (voir `LICENSE`), car il inclut Stockfish, lui-même sous GPL-3.0.
`chess.js` est sous licence BSD-2-Clause © Jeff Hlywa.
Les pièces (`public/pieces/cburnett`) sont le jeu « cburnett » de [Colin M.L. Burnett](https://en.wikipedia.org/wiki/User:Cburnett), sous licence GPLv2+ (repris du dépôt [lichess-org/lila](https://github.com/lichess-org/lila)).
