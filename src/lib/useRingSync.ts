import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppData } from '@/types';
import type { AppDataPatch } from './useAppData';
import { mergeRing, parseRing, type RingReading } from './ringParse';
import { dateKey } from './utils';

export interface RingStatus {
  state: 'idle' | 'loading' | 'empty' | 'ok' | 'error';
  reading?: RingReading;
}

const MIN_INTERVAL_MS = 60_000;

/**
 * Relève la boîte de la bague à l'ouverture et à chaque retour au premier plan.
 *
 * `ready` doit rester faux tant que le SERVEUR n'a pas répondu : une écriture
 * automatique partie d'un vieux cache local serait datée d'aujourd'hui et
 * écraserait des données plus récentes venues d'un autre appareil.
 */
export function useRingSync(data: AppData, update: (p: AppDataPatch) => void, ready: boolean) {
  const [status, setStatus] = useState<RingStatus>({ state: 'idle' });
  const access = data.ringAccess || null;
  const accessRef = useRef(access);
  accessRef.current = access;
  const updateRef = useRef(update);
  updateRef.current = update;
  const last = useRef(0);
  const busy = useRef(false);

  const sync = useCallback(async (force = false) => {
    const a = accessRef.current;
    if (!a || busy.current) return;
    if (!force && Date.now() - last.current < MIN_INTERVAL_MS) return;
    busy.current = true;
    last.current = Date.now();
    setStatus((s) => ({ ...s, state: 'loading' }));
    try {
      const { readRing } = await import('./ringRemote');
      const text = await readRing(a);
      if (accessRef.current?.uid !== a.uid) return; // accès changé entre-temps
      if (!text.trim()) {
        setStatus({ state: 'empty' });
        return;
      }
      const today = dateKey();
      const reading = parseRing(text, today);
      updateRef.current((prev) => {
        const days = mergeRing(prev.days || {}, reading.days, today);
        return days ? { days } : prev;
      });
      setStatus({ state: 'ok', reading });
    } catch (e) {
      console.warn('Synchro bague échouée :', e);
      setStatus({ state: 'error' });
    } finally {
      busy.current = false;
    }
  }, []);

  const uid = access?.uid;
  useEffect(() => {
    if (!ready || !uid) return;
    sync(true);
    const onShow = () => { if (document.visibilityState === 'visible') sync(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [ready, uid, sync]);

  return { status, sync };
}
