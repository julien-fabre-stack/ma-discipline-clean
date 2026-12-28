import raw from '../data/definitions_tssr.json';

/**
 * Définitions TSSR affichées pendant les repos du lecteur de séance.
 *
 * Le fichier JSON est importé statiquement : il part dans le chunk JS du
 * lecteur, donc dans le précache du service worker → disponible hors ligne.
 *
 * Tirage « sac mélangé » : on mélange toutes les définitions, on les sort une
 * par une, et on ne remélange qu'une fois le sac vide. Le sac est conservé
 * dans localStorage (propre à l'appareil, hors synchro Firestore) pour que le
 * « sans répétition » tienne d'une séance à l'autre.
 */

export interface TssrDef {
  id: number;
  theme: string;
  terme: string;
  def: string;
}

export interface TssrBag {
  /** Ids restant à afficher, dans l'ordre de sortie. */
  queue: number[];
  /** Dernier id affiché (évite un doublon à la jonction de deux cycles). */
  last: number | null;
  /** Nombre de définitions au moment du mélange (fichier modifié → on repart). */
  n: number;
}

export const TSSR_DEFS: TssrDef[] = (raw as { definitions: TssrDef[] }).definitions.filter(
  (d) => !!d && typeof d.id === 'number' && !!d.terme && !!d.def
);

const BAG_KEY = 'tssr_defs_bag';

/** Mélange de Fisher-Yates (ne modifie pas le tableau d'entrée). */
export function shuffleIds(ids: number[], rng: () => number = Math.random): number[] {
  const a = ids.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Sort l'id suivant du sac. Logique pure (testée) : sac vide, absent, invalide
 * ou fichier modifié → nouveau mélange complet.
 */
export function drawFromBag(
  bag: TssrBag | null,
  allIds: number[],
  rng: () => number = Math.random
): { id: number; bag: TssrBag } | null {
  if (allIds.length === 0) return null;
  const known = new Set(allIds);
  const valid =
    !!bag && Array.isArray(bag.queue) && bag.n === allIds.length && bag.queue.every((x) => known.has(x));
  const last = bag && typeof bag.last === 'number' ? bag.last : null;
  let queue = valid && bag ? bag.queue.slice() : [];

  if (queue.length === 0) {
    queue = shuffleIds(allIds, rng);
    // Nouveau cycle : ne pas recommencer par la définition qu'on vient de voir.
    if (queue.length > 1 && queue[0] === last) {
      const k = 1 + Math.floor(rng() * (queue.length - 1));
      [queue[0], queue[k]] = [queue[k], queue[0]];
    }
  }

  const id = queue[0];
  return { id, bag: { queue: queue.slice(1), last: id, n: allIds.length } };
}

function loadBag(): TssrBag | null {
  try {
    const s = localStorage.getItem(BAG_KEY);
    return s ? (JSON.parse(s) as TssrBag) : null;
  } catch {
    return null;
  }
}

function saveBag(bag: TssrBag) {
  try {
    localStorage.setItem(BAG_KEY, JSON.stringify(bag));
  } catch {
    /* quota ou stockage indisponible : le tirage reste aléatoire */
  }
}

/** Définition suivante (à appeler une fois par repos). */
export function nextTssrDef(): TssrDef | null {
  const res = drawFromBag(
    loadBag(),
    TSSR_DEFS.map((d) => d.id)
  );
  if (!res) return null;
  saveBag(res.bag);
  return TSSR_DEFS.find((d) => d.id === res.id) ?? null;
}
