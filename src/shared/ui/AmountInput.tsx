import { useEffect, useState, type CSSProperties } from 'react';
import { parseAmount, roundCents } from '@/lib/savings';
import { useTheme } from '@/shared/theme/ThemeProvider';

const fmtInput = (n: number): string => String(n).replace('.', ',');

/**
 * Champ numérique à virgule : garde sa propre chaîne de saisie (pour taper « 12, » ou
 * « - » sans que le champ se réinitialise) et ne remonte que des nombres
 * valides, arrondis au centime. Une saisie vide vaut 0.
 */
export function AmountInput({
  value,
  onCommit,
  allowNegative = false,
  className = '',
  style,
  ariaLabel,
}: {
  value: number;
  onCommit: (n: number) => void;
  allowNegative?: boolean;
  className?: string;
  style?: CSSProperties;
  ariaLabel: string;
}) {
  const { C } = useTheme();
  const [str, setStr] = useState(() => fmtInput(value));

  // Resynchronise uniquement si la valeur change de l'extérieur (snapshot
  // distant) ; une saisie équivalente (« 12, » = 12) n'est pas écrasée.
  useEffect(() => {
    setStr((s) => (parseAmount(s) === value ? s : fmtInput(value)));
  }, [value]);

  const pattern = allowNegative ? /^-?\d*[.,]?\d*$/ : /^\d*[.,]?\d*$/;

  return (
    <input
      // Pas de inputMode numérique quand le signe « - » est permis : le
      // pavé numérique iOS n'a pas de touche moins.
      inputMode={allowNegative ? undefined : 'decimal'}
      aria-label={ariaLabel}
      value={str}
      onChange={(e) => {
        const v = e.target.value;
        if (!pattern.test(v)) return;
        setStr(v);
        const n = parseAmount(v);
        if (n != null) onCommit(roundCents(n));
      }}
      className={className}
      style={{ background: C.surf2, color: C.text, border: `1px solid ${C.line}`, ...style }}
    />
  );
}
