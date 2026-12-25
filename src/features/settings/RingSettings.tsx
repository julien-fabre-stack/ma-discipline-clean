import { useState } from 'react';
import type { AppData } from '@/types';
import type { AppDataPatch } from '@/lib/useAppData';
import type { RingStatus } from '@/lib/useRingSync';
import { ringUrls, createRingAccess, revokeRingAccess } from '@/lib/ringRemote';
import { ringRecipe } from '@/lib/ringRecipe';
import { measuresLine } from '@/lib/measures';
import { parseKey } from '@/lib/utils';
import { useTheme } from '@/shared/theme/ThemeProvider';
import { Icon, useConfirm } from '@/shared/ui';

export interface RingSettingsProps {
  data: AppData;
  update: (patch: AppDataPatch) => void;
  online: boolean;
  /** Vrai une fois les données du serveur reçues. */
  ready: boolean;
  status: RingStatus;
  sync: (force?: boolean) => void;
}

const STATE_LABEL: Record<RingStatus['state'], string> = {
  idle: 'Pas encore relevé.',
  loading: 'Lecture en cours…',
  empty: 'Aucun envoi reçu du raccourci pour le moment.',
  ok: 'Dernier envoi du raccourci :',
  error: 'Lecture impossible. Vérifie la connexion, puis réessaie.',
};

export function RingSettings({ data, update, online, ready, status, sync }: RingSettingsProps) {
  const { C, dawn, cardShadow } = useTheme();
  const askConfirm = useConfirm();
  const access = data.ringAccess || null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const card = { background: C.surf, border: `1px solid ${C.line}`, boxShadow: cardShadow() };

  const enable = async () => {
    setBusy(true);
    setError('');
    try {
      const ringAccess = await createRingAccess();
      update({ ringAccess });
    } catch (e) {
      const code = (e as { code?: string; message?: string }).code || (e as Error).message;
      setError(`Activation impossible (${code}).`);
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    if (!access) return;
    const ok = await askConfirm({
      title: 'Désactiver la synchro',
      message: 'Le raccourci ne pourra plus rien envoyer. Tes mesures déjà reçues sont gardées.',
    });
    if (!ok) return;
    setBusy(true);
    setError('');
    try {
      await revokeRingAccess(access);
      update({ ringAccess: null });
    } catch (e) {
      const code = (e as { code?: string; message?: string }).code || (e as Error).message;
      setError(`Désactivation impossible (${code}).`);
    } finally {
      setBusy(false);
    }
  };

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      setTimeout(() => setCopied(''), 2000);
    } catch {
      setError('Copie impossible : appuie longuement sur le texte pour le copier.');
    }
  };

  const errorLine = error && <div className="text-sm mt-3" style={{ color: C.ember }}>{error}</div>;

  if (!access) {
    return (
      <div className="px-5">
        <div className="rounded-2xl p-4" style={card}>
          <div className="text-sm leading-relaxed mb-4">
            Remplit tout seul tes pas, ton sommeil et ton pouls au repos, à partir de Santé.
          </div>
          <button
            onClick={enable}
            disabled={busy || !online || !ready}
            className="w-full py-3 rounded-xl font-semibold text-sm"
            style={{ background: dawn, color: '#1A1206', opacity: busy || !online || !ready ? 0.5 : 1 }}
          >
            {busy ? 'Activation…' : 'Activer la synchro'}
          </button>
          <div className="text-xs mt-3 leading-relaxed" style={{ color: C.dim }}>
            Crée un accès à part pour le raccourci iPhone. Il ne voit ni tes repas, ni tes notes, ni ton agenda.
          </div>
          {!online && <div className="text-xs mt-2" style={{ color: C.gold }}>Connexion nécessaire.</div>}
          {errorLine}
        </div>
      </div>
    );
  }

  const urls = ringUrls(access);
  const items: [string, string][] = [
    ['Adresse 1', urls.login],
    ['E-mail', access.email],
    ['Mot de passe', access.password],
    ['Adresse 2', urls.send],
  ];
  const received = Object.entries(status.reading?.days || {}).sort(([a], [b]) => (a < b ? 1 : -1));

  return (
    <div className="px-5">
      <div className="rounded-2xl p-4 mb-4" style={card}>
        <div className="text-xs tracking-widest uppercase mb-3" style={{ color: C.dim }}>Réception</div>
        <div className="text-sm">{STATE_LABEL[status.state]}</div>
        {received.map(([k, m]) => (
          <div key={k} className="text-xs mt-2" style={{ color: C.dim }}>
            <span style={{ color: C.gold }}>
              {parseKey(k).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>{' '}
            {measuresLine(m)}
          </div>
        ))}
        {(status.reading?.problems || []).map((p) => (
          <div key={p} className="text-xs mt-2" style={{ color: C.ember }}>{p}</div>
        ))}
        <button
          onClick={() => sync(true)}
          disabled={status.state === 'loading' || !online || !ready}
          className="w-full py-2.5 rounded-xl font-semibold text-sm mt-4"
          style={{ background: C.surf2, color: C.gold }}
        >
          Relever maintenant
        </button>
      </div>

      <div className="rounded-2xl p-4 mb-4" style={card}>
        <div className="text-xs tracking-widest uppercase mb-3" style={{ color: C.dim }}>Raccourci iPhone</div>
        <button
          onClick={() => copy('Raccourci', ringRecipe({ ...urls, email: access.email, password: access.password }))}
          className="w-full py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2"
          style={{ background: copied === 'Raccourci' ? C.ok : dawn, color: '#1A1206' }}
        >
          <Icon name={copied === 'Raccourci' ? 'check' : 'copy'} size={16} />
          {copied === 'Raccourci' ? 'Copié !' : 'Copier le raccourci complet'}
        </button>
        <div className="text-xs mt-3 mb-4 leading-relaxed" style={{ color: C.dim }}>
          Colle-le dans Raccourcis → + → « Décrire un raccourci ». Il contient ton accès : ne le partage pas.
        </div>
        <div className="text-xs mb-2" style={{ color: C.dim }}>Ou valeur par valeur :</div>
        {items.map(([label, value]) => (
          <button
            key={label}
            onClick={() => copy(label, value)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl mb-2 text-left"
            style={{ background: C.surf2 }}
          >
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold">{label}</span>
              <span className="block text-[11px] truncate" style={{ color: C.dim }}>
                {label === 'Mot de passe' ? '••••••••' : value}
              </span>
            </span>
            <Icon name={copied === label ? 'check' : 'copy'} size={16} color={copied === label ? C.ok : C.gold} />
          </button>
        ))}
      </div>

      <button
        onClick={disable}
        disabled={busy || !online}
        className="w-full py-3 rounded-2xl font-semibold text-sm"
        style={{ background: C.surf, color: C.dim }}
      >
        {busy ? 'Désactivation…' : 'Désactiver la synchro'}
      </button>
      {errorLine}
    </div>
  );
}
