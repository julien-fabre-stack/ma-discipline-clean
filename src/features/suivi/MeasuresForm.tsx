import { useEffect, useRef, useState } from 'react';
import type { DayMeasures } from '@/types';
import { MEASURE_FIELDS, formatMeasure, parseMeasure, type MeasureField, type MeasureKey } from '@/lib/measures';
import { useTheme } from '@/shared/theme/ThemeProvider';

export interface MeasuresFormProps {
  measures: DayMeasures;
  onSave: (key: MeasureKey, value: number | null) => void;
}

/**
 * Mesures d'UN jour. À monter avec key={dayKey} : chaque jour a sa propre
 * instance, donc une saisie ne peut jamais glisser sur un autre jour.
 */
export function MeasuresForm({ measures, onSave }: MeasuresFormProps) {
  const { C } = useTheme();
  return (
    <div className="rounded-xl overflow-hidden mb-1" style={{ border: `1px solid ${C.line}` }}>
      {MEASURE_FIELDS.map((f, i) => (
        <MeasureRow
          key={f.key}
          field={f}
          value={measures[f.key]}
          background={i % 2 ? C.night : C.surf2}
          onSave={onSave}
        />
      ))}
    </div>
  );
}

function MeasureRow({ field, value, background, onSave }: {
  field: MeasureField;
  value: number | null | undefined;
  background: string;
  onSave: MeasuresFormProps['onSave'];
}) {
  const { C } = useTheme();
  const [text, setText] = useState(() => formatMeasure(field.key, value));
  const [invalid, setInvalid] = useState(false);
  const focused = useRef(false);

  // Synchro externe (autre appareil), sauf pendant la frappe.
  useEffect(() => {
    if (focused.current) return;
    setText(formatMeasure(field.key, value));
    setInvalid(false);
  }, [field.key, value]);

  const commit = () => {
    const parsed = parseMeasure(field.key, text);
    if (!parsed.ok) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setText(formatMeasure(field.key, parsed.value));
    const next = parsed.value ?? null;
    if (next !== (value ?? null)) onSave(field.key, next);
  };

  // Changement de jour ou d'onglet pendant la frappe : on sauve avant de partir.
  const commitRef = useRef(commit);
  commitRef.current = commit;
  useEffect(() => () => {
    if (focused.current) commitRef.current();
  }, []);

  return (
    <label className="flex flex-wrap items-center gap-2 px-2.5 py-1.5" style={{ background }}>
      <span className="text-xs flex-1 min-w-0" style={{ color: C.dim }}>{field.label}</span>
      <input
        type="text"
        // « 7h30 » exige le clavier complet ; les autres, un pavé numérique.
        inputMode={field.key === 'sleep' ? 'text' : field.key === 'weight' ? 'decimal' : 'numeric'}
        enterKeyHint="done"
        autoComplete="off"
        value={text}
        placeholder={field.placeholder}
        aria-invalid={invalid}
        onFocus={() => { focused.current = true; }}
        onChange={(e) => { setText(e.target.value); setInvalid(false); }}
        onBlur={() => { focused.current = false; commit(); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        className="px-2 py-1.5 rounded-lg outline-none text-right tabular-nums"
        // 16px : en dessous, iOS zoome sur le champ au focus.
        style={{ width: 78, fontSize: 16, background: C.surf, color: C.text, border: `1px solid ${invalid ? C.ember : C.line}` }}
      />
      {invalid && (
        <span className="w-full text-[11px] text-right" style={{ color: C.ember }}>
          Valeur non valide, non enregistrée
        </span>
      )}
    </label>
  );
}
