/**
 * Gardes pures extraites de useAppData.ts pour être testables unitairement,
 * sans dépendance React ni Firebase. Le comportement est STRICTEMENT
 * identique à la version inline précédente.
 */

/**
 * Retire récursivement toutes les valeurs `undefined` d'un objet/tableau.
 * Firestore REJETTE tout document contenant `undefined` (contrairement à
 * `null`, accepté). Une seule valeur `undefined` glissée dans AppData
 * suffisait à faire échouer TOUTES les écritures suivantes — silencieusement.
 * Ce nettoyage élimine cette classe d'échec à la racine.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((v) => stripUndefined(v)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) out[k] = stripUndefined(v);
    }
    return out as T;
  }
  return value;
}

/** Décision prise pour chaque snapshot Firestore entrant. */
export type SnapshotDecision =
  /** Appliquer le snapshot (cas normal). */
  | 'accept'
  /** Ignorer : une saisie locale est en cours de débounce (localDirty). */
  | 'ignore-dirty'
  /** Ignorer : snapshot plus ancien que l'état local (cache/pending). */
  | 'ignore-stale'
  /**
   * Ignorer ET re-pousser l'état local vers le serveur : le SERVEUR
   * lui-même est en retard (écriture perdue : débounce tué par iOS,
   * setDoc échoué…). C'est l'auto-guérison du bug « bloqué au 29 juin ».
   */
  | 'repush-local'
  /**
   * Ignorer : même version que l'état affiché (écho de notre propre écriture).
   * L'appliquer recréerait tout l'état pour rien, et un écho venu d'un cache
   * incomplet pourrait même l'appauvrir.
   */
  | 'ignore-same'
  /**
   * Ignorer : cache seul, document absent ou partiel. Sans réponse du serveur
   * on NE SAIT PAS ce qu'il contient : afficher les valeurs par défaut
   * permettrait à une simple coche de les écrire par-dessus les vraies données.
   */
  | 'wait-server';

export interface SnapshotContext {
  /** True si une modification locale attend son flush (débounce en cours). */
  localDirty: boolean;
  /** True si un état est déjà affiché (dataRef.current !== null). */
  hasLocalData: boolean;
  /** updatedAt de l'état local (0 si absent). */
  localUpdatedAt: number;
  /** updatedAt du snapshot entrant, après migrateData (0 si absent). */
  incomingUpdatedAt: number;
  /** snap.metadata.fromCache */
  fromCache: boolean;
  /** snap.metadata.hasPendingWrites */
  hasPendingWrites: boolean;
  /** Document absent, ou sans ses champs obligatoires. */
  incomplete?: boolean;
  /** True si un état confirmé par le serveur a déjà été appliqué. */
  serverApplied?: boolean;
}

/**
 * GARDE DE FRAÎCHEUR — cœur du correctif de synchro.
 * Règles, dans l'ordre :
 * 1. Saisie locale en cours + état déjà affiché → on n'écrase rien
 *    (exception : premier chargement, hasLocalData=false, pour ne pas
 *    rester sur un écran vide).
 * 2. Snapshot plus ancien que l'état local → jamais appliqué. S'il vient
 *    du serveur (fromCache=false, pas de pendingWrites), on re-pousse
 *    l'état local pour remettre le serveur à niveau.
 * 3. Même version → ignoré, sauf la première confirmation du serveur, qui
 *    peut contenir des modifications faites sur un autre appareil.
 * 4. Sinon → accepté.
 * Règle préalable : un cache absent ou partiel n'est jamais appliqué.
 */
export function decideSnapshot(ctx: SnapshotContext): SnapshotDecision {
  if (ctx.incomplete && ctx.fromCache) return 'wait-server';
  if (ctx.localDirty && ctx.hasLocalData) return 'ignore-dirty';
  if (ctx.hasLocalData && ctx.incomingUpdatedAt < ctx.localUpdatedAt) {
    if (!ctx.fromCache && !ctx.hasPendingWrites) return 'repush-local';
    return 'ignore-stale';
  }
  if (
    ctx.hasLocalData &&
    ctx.localUpdatedAt > 0 &&
    ctx.incomingUpdatedAt === ctx.localUpdatedAt &&
    (ctx.serverApplied || ctx.fromCache || ctx.hasPendingWrites)
  ) {
    return 'ignore-same';
  }
  return 'accept';
}

/**
 * Réduit l'état à ce qui a changé depuis `baseline`, dernier état dont on SAIT
 * que le serveur le contient. Comparaison par référence : chaque écriture de
 * l'app recopie ce qu'elle modifie et garde les autres références.
 *
 * Avant, chaque coche renvoyait tout le document (des centaines de Ko), et un
 * appareil resté en arrière écrasait les listes modifiées ailleurs.
 *
 * - `baseline` null (rien de confirmé) → état complet.
 * - aucun changement → null (rien à écrire).
 */
export function diffForSync<T extends { days: Record<string, unknown> }>(
  next: T,
  baseline: T | null
): Partial<T> | null {
  if (!baseline) return next;
  const out: Partial<T> = {};
  let changed = false;
  for (const key of Object.keys(next) as (keyof T)[]) {
    if (next[key] === baseline[key]) continue;
    if (key === 'days') {
      const days: Record<string, unknown> = {};
      for (const k of Object.keys(next.days)) {
        if (next.days[k] !== baseline.days[k]) days[k] = next.days[k];
      }
      if (!Object.keys(days).length) continue;
      out.days = days as T['days'];
    } else {
      out[key] = next[key];
    }
    changed = true;
  }
  return changed ? out : null;
}
