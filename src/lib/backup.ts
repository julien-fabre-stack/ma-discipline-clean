import type { AppData } from '@/types';
import { migrateData } from './defaults';
import { parseRemoteAppData } from './schema';

/** Contenu du fichier de sauvegarde, SANS l'accès de la bague (mot de passe). */
export function backupJson(data: AppData): string {
  const copy: Partial<AppData> = { ...data };
  delete copy.ringAccess;
  return JSON.stringify(copy, null, 2);
}

/**
 * Lit une sauvegarde et la fusionne avec l'état courant. Retourne null si le
 * fichier n'est pas une sauvegarde Ma Discipline valide : dans ce cas RIEN
 * n'est modifié. L'accès de la bague en cours est toujours conservé.
 */
export function restoreBackup(text: string, current: AppData): AppData | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = parseRemoteAppData(raw);
  if (!parsed.ok || !parsed.data.days || !Array.isArray(parsed.data.workouts)) return null;
  return migrateData({
    ...current,
    ...parsed.data,
    ringAccess: current.ringAccess ?? null,
  });
}
