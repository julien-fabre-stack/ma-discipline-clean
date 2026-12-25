import type { DayMeasures } from '@/types';

/**
 * « Mesures du jour » — logique PURE (testable sans React).
 *
 * Saisie tolérante (virgule décimale, espaces, « 7h30 », « 7:30 »), bornes de
 * plausibilité strictes : une valeur hors plage est REJETÉE, jamais corrigée
 * ni enregistrée silencieusement. Champ vide = pas de donnée (jamais 0).
 */

export type MeasureKey = keyof DayMeasures;

export interface MeasureField {
  key: MeasureKey;
  label: string;
  placeholder: string;
  min: number;
  max: number;
}

/** Bornes exprimées dans l'unité de stockage (sommeil en minutes). */
export const MEASURE_FIELDS: MeasureField[] = [
  { key: 'weight', label: 'Poids (kg)', placeholder: '77,9', min: 30, max: 300 },
  { key: 'steps', label: 'Pas', placeholder: '10000', min: 0, max: 100000 },
  { key: 'sleep', label: 'Sommeil', placeholder: '7h30', min: 0, max: 1200 },
  { key: 'rhr', label: 'Pouls repos', placeholder: '55', min: 25, max: 150 },
];

export type ParsedMeasure =
  | { ok: true; value: number | undefined }
  | { ok: false };

function parseSleep(s: string): number | null {
  const hm = s.match(/^(\d{1,2})(?:h|:)(\d{1,2})?(?:min|mn|m)?$/i);
  if (hm) {
    const minutes = hm[2] ? Number(hm[2]) : 0;
    return minutes < 60 ? Number(hm[1]) * 60 + minutes : null;
  }
  // Nombre seul = heures décimales (« 7,5 » → 7h30).
  return /^\d{1,2}(\.\d+)?$/.test(s) ? Math.round(Number(s) * 60) : null;
}

/** Convertit le texte saisi en valeur stockable. Vide → undefined (effacer). */
export function parseMeasure(key: MeasureKey, raw: string): ParsedMeasure {
  const s = raw.replace(/\s/g, '').replace(',', '.');
  if (!s) return { ok: true, value: undefined };

  let n: number | null = null;
  if (key === 'sleep') n = parseSleep(s);
  else if (key === 'weight') n = /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * 10) / 10 : null;
  else n = /^\d+$/.test(s) ? Number(s) : null;

  const field = MEASURE_FIELDS.find((f) => f.key === key);
  if (n === null || !field || n < field.min || n > field.max) return { ok: false };
  return { ok: true, value: n };
}

/** 405 → « 6h45 ». */
export function formatSleep(minutes: number): string {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, '0')}`;
}

/** Valeur stockée → texte affiché dans le champ de saisie. */
export function formatMeasure(key: MeasureKey, value: number | undefined): string {
  if (value === undefined || value === null) return '';
  if (key === 'sleep') return formatSleep(value);
  return String(value).replace('.', ',');
}

/** Ligne lisible pour l'export ; null si aucune mesure ce jour-là. */
export function measuresLine(m: DayMeasures | undefined): string | null {
  if (!m) return null;
  const parts: string[] = [];
  if (m.weight != null) parts.push(`poids ${formatMeasure('weight', m.weight)} kg`);
  if (m.steps != null) parts.push(`${m.steps} pas`);
  if (m.sleep != null) parts.push(`sommeil ${formatSleep(m.sleep)}`);
  if (m.rhr != null) parts.push(`pouls repos ${m.rhr} bpm`);
  return parts.length ? parts.join(' | ') : null;
}

/** Moyennes sur la période, calculées uniquement sur les jours renseignés. */
export function measuresSummary(list: (DayMeasures | undefined)[]): string[] {
  const valuesOf = (key: MeasureKey) =>
    list.map((m) => m?.[key]).filter((v): v is number => typeof v === 'number');
  const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const days = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;
  const out: string[] = [];

  const weight = valuesOf('weight');
  if (weight.length) {
    const kg = (n: number) => n.toFixed(1).replace('.', ',');
    const trend = weight.length > 1 ? ` (premier ${kg(weight[0])} → dernier ${kg(weight[weight.length - 1])})` : '';
    out.push(`Poids moy : ${kg(avg(weight))} kg${trend} · ${days(weight.length)}`);
  }
  const steps = valuesOf('steps');
  if (steps.length) out.push(`Pas moy : ${Math.round(avg(steps))}/jour · ${days(steps.length)}`);
  const sleep = valuesOf('sleep');
  if (sleep.length) out.push(`Sommeil moy : ${formatSleep(avg(sleep))} · ${days(sleep.length)}`);
  const rhr = valuesOf('rhr');
  if (rhr.length) out.push(`Pouls repos moy : ${Math.round(avg(rhr))} bpm · ${days(rhr.length)}`);
  return out;
}
