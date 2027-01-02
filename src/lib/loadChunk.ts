const KEY = 'chunk_reload_at';
const MIN_DELAY_MS = 30_000;

/**
 * Charge un écran à la demande. Juste après une mise à jour, l'ancienne page
 * peut réclamer un fichier qui n'existe plus : on recharge alors la page UNE
 * fois pour prendre la nouvelle version. Si ça échoue encore, l'erreur remonte
 * (écran « Réessayer ») au lieu de recharger en boucle.
 */
export async function loadChunk<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (e) {
    let canReload = false;
    try {
      const last = Number(sessionStorage.getItem(KEY)) || 0;
      canReload = Date.now() - last > MIN_DELAY_MS;
      if (canReload) sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* stockage indisponible : pas de rechargement, pour éviter une boucle */
    }
    if (!canReload) throw e;
    window.location.reload();
    return new Promise<T>(() => { /* la page se recharge */ });
  }
}
