import type { DayEntry, DayMeasures, DaysMap } from '@/types';
import { addDays, dateKey } from './utils';

/**
 * Synchro bague — analyse PURE du texte envoyé par le raccourci iPhone.
 *
 * Le raccourci reste volontairement « bête » : il recopie les échantillons de
 * Santé des derniers jours, et tous les calculs se font ici (testables, et
 * corrigeables sans retoucher le raccourci). Format : des titres de section
 * seuls sur leur ligne, puis une valeur par ligne.
 *
 *   PASDATE / PAS              pas, groupés par jour
 *   DEBUT / FIN / PHASE        segments de sommeil
 *   COEURDATE / COEUR          fréquence cardiaque
 *
 * Chaque envoi couvre plusieurs jours : un matin raté est rattrapé au suivant.
 */

const SECTIONS = ['PASDATE', 'PAS', 'DEBUT', 'FIN', 'PHASE', 'COEURDATE', 'COEUR'] as const;
type Section = (typeof SECTIONS)[number];

const MIN = 60_000;
/** Deux segments séparés de moins de 2 h appartiennent à la même nuit. */
const SESSION_GAP = 120 * MIN;
/** Moins de mesures que ça pendant le sommeil : pouls non calculé. */
const MIN_HR_SAMPLES = 6;

const strip = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const MONTHS = ['janv', 'fevr', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];

/** Date telle qu'écrite par Raccourcis (français, ISO ou JJ/MM/AAAA) → epoch ms. */
export function parseWhen(raw: string): number | null {
  const s = strip(raw).replace(/\s+/g, ' ').trim();
  let y: number, mo: number, d: number, rest: string;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(.*)$/);
  if (m) {
    if (/t\d{2}:\d{2}.*(z|[+-]\d{2}:?\d{2})$/.test(s)) {
      const t = Date.parse(raw.trim().replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
      return Number.isNaN(t) ? null : t;
    }
    [y, mo, d, rest] = [+m[1], +m[2], +m[3], m[4]];
  } else if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)$/))) {
    [y, mo, d, rest] = [+m[3], +m[2], +m[1], m[4]];
  } else if ((m = s.match(/^(?:[a-z]+\.? )?(\d{1,2})(?:er)? ([a-z]+)\.? (\d{4})(.*)$/))) {
    const name = m[2];
    mo = MONTHS.findIndex((x) => name.startsWith(x)) + 1;
    [y, d, rest] = [+m[3], +m[1], m[4]];
  } else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const t = rest.match(/(\d{1,2})[:h](\d{2})(?::(\d{2}))?/);
  return new Date(y, mo - 1, d, t ? +t[1] : 0, t ? +t[2] : 0, t && t[3] ? +t[3] : 0).getTime();
}

/** « 11 240 pas », « 54 bpm », « 54,5 » → nombre. */
export function parseCount(raw: string): number | null {
  const m = raw.replace(/\s/g, '').match(/^(\d+)(?:[.,](\d+))?/);
  return m ? Number(`${m[1]}.${m[2] || 0}`) : null;
}

function readSections(text: string): Record<Section, string[]> {
  const out = Object.fromEntries(SECTIONS.map((s) => [s, []])) as unknown as Record<Section, string[]>;
  let cur: Section | null = null;
  for (const line of text.split(/\r?\n/)) {
    const l = line.trim();
    if (!l) continue;
    const title = strip(l).replace(/œ/g, 'oe').replace(/[^a-z]/g, '').toUpperCase();
    const hit = SECTIONS.find((s) => s === title);
    if (hit) cur = hit;
    else if (cur) out[cur].push(l);
  }
  return out;
}

export interface RingReading {
  days: Record<string, DayMeasures>;
  /** Problèmes lisibles par l'utilisateur ; la donnée concernée est ignorée. */
  problems: string[];
}

export function parseRing(text: string, today: string): RingReading {
  const s = readSections(text);
  const days: Record<string, DayMeasures> = {};
  const problems: string[] = [];
  const put = (k: string, patch: DayMeasures) => { days[k] = { ...days[k], ...patch }; };

  // --- Pas : jours TERMINÉS uniquement ---
  if (!s.PAS.length) problems.push('Pas : rien reçu.');
  else if (s.PAS.length !== s.PASDATE.length) problems.push('Pas : dates et valeurs ne correspondent pas.');
  else {
    const keys = s.PASDATE.map(parseWhen).map((t) => (t === null ? null : dateKey(new Date(t))));
    if (keys.includes(null)) problems.push(`Pas : date illisible (« ${s.PASDATE[keys.indexOf(null)]} »).`);
    else if (new Set(keys).size !== keys.length) {
      // Additionner compterait deux fois iPhone + bague : on refuse.
      problems.push('Pas : à grouper par jour dans le raccourci.');
    } else {
      keys.forEach((k, i) => {
        const n = parseCount(s.PAS[i]);
        if (k && k < today && n !== null && n <= 100000) put(k, { steps: Math.round(n) });
      });
    }
  }

  // --- Sommeil : segments fusionnés (sans double compte), puis nuits ---
  const sessions: { start: number; end: number; asleep: number; seg: [number, number][] }[] = [];
  if (!s.DEBUT.length) problems.push('Sommeil : rien reçu.');
  else if (s.DEBUT.length !== s.FIN.length || s.DEBUT.length !== s.PHASE.length) {
    problems.push('Sommeil : débuts, fins et phases ne correspondent pas.');
  } else {
    const segs: [number, number][] = [];
    let unreadable = 0;
    s.DEBUT.forEach((raw, i) => {
      if (/\blit\b|bed|veil|awake/.test(strip(s.PHASE[i]))) return; // au lit / éveillé
      const a = parseWhen(raw);
      const b = parseWhen(s.FIN[i]);
      if (a === null || b === null) unreadable++;
      else if (b > a && b - a < 24 * 60 * MIN) segs.push([a, b]);
    });
    if (unreadable) problems.push(`Sommeil : ${unreadable} date(s) illisible(s) (« ${s.DEBUT[0]} »).`);
    segs.sort((x, y) => x[0] - y[0]);
    for (const [a, b] of segs) {
      const last = sessions[sessions.length - 1];
      if (last && a - last.end <= SESSION_GAP) {
        const from = Math.max(a, last.end);
        if (b > from) {
          last.asleep += b - from;
          last.seg.push([from, b]);
          last.end = b;
        }
      } else sessions.push({ start: a, end: b, asleep: b - a, seg: [[a, b]] });
    }
    // La plus ancienne nuit peut être coupée par la fenêtre de recherche.
    if (sessions.length >= 3) sessions.shift();
    for (const n of sessions) {
      const k = dateKey(new Date(n.end));
      if (k <= today) put(k, { sleep: Math.min(1200, (days[k]?.sleep || 0) + Math.round(n.asleep / MIN)) });
    }
  }

  // --- Pouls au repos : valeur basse (10e centile) pendant le sommeil ---
  if (!s.COEUR.length) problems.push('Pouls : rien reçu.');
  else if (s.COEUR.length !== s.COEURDATE.length) problems.push('Pouls : dates et valeurs ne correspondent pas.');
  else {
    const byDay: Record<string, number[]> = {};
    s.COEURDATE.forEach((raw, i) => {
      const t = parseWhen(raw);
      const v = parseCount(s.COEUR[i]);
      if (t === null || v === null || v < 25 || v > 150) return;
      const night = sessions.find((n) => n.seg.some(([a, b]) => t >= a && t <= b));
      if (night) (byDay[dateKey(new Date(night.end))] ||= []).push(v);
    });
    for (const [k, list] of Object.entries(byDay)) {
      if (k > today || list.length < MIN_HR_SAMPLES) continue;
      list.sort((a, b) => a - b);
      put(k, { rhr: Math.round(list[Math.floor((list.length - 1) * 0.1)]) });
    }
  }
  return { days, problems };
}

/**
 * Reporte les valeurs de la bague dans les jours. Une valeur saisie, corrigée
 * ou effacée À LA MAIN gagne toujours : on ne remplace que ce qui est encore
 * identique au dernier import. Retourne null si rien ne change.
 */
export function mergeRing(days: DaysMap, reading: Record<string, DayMeasures>, today: string): DaysMap | null {
  let out: DaysMap | null = null;
  for (const [k, vals] of Object.entries(reading)) {
    if (k < addDays(today, -31)) continue;
    const cur: DayEntry = days[k] || {};
    const measures = { ...cur.measures };
    const auto = { ...cur.measuresAuto };
    let changed = false;
    for (const key of ['steps', 'sleep', 'rhr'] as const) {
      const v = vals[key];
      if (v == null || v === auto[key]) continue;
      if ((measures[key] ?? null) !== (auto[key] ?? null)) continue; // touché à la main
      measures[key] = v;
      auto[key] = v;
      changed = true;
    }
    if (changed) out = { ...(out || days), [k]: { ...cur, measures, measuresAuto: auto } };
  }
  return out;
}
