import { useRef, type ButtonHTMLAttributes } from 'react';

/** Écart max (px) entre appui et relâchement : au-delà, c'est un glissement. */
const MAX_MOVE = 12;
/** Un clic qui suit un toucher de moins de ce délai en est l'écho. */
const ECHO_MS = 700;

// Partagé entre TOUS les TapButton : l'écho peut viser un autre bouton que
// celui qui a été touché, c'est justement le bug à neutraliser.
let lastTap = -Infinity;

export interface TapButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> {
  onTap: () => void;
}

/**
 * Bouton pour les listes cochées très vite.
 *
 * Le `click` est fabriqué par le navigateur APRÈS le toucher. Quand deux
 * touchers s'enchaînent sur des lignes voisines, il peut arriver sur la ligne
 * précédente : elle se décoche. On réagit donc au toucher lui-même, toujours
 * rattaché à la ligne sur laquelle le doigt s'est posé, et on empêche le `click`
 * qui suit. Un `click` sans toucher (clavier, lecteur d'écran) reste accepté.
 */
export function TapButton({ onTap, style, ...rest }: TapButtonProps) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const tapped = useRef(false);
  return (
    <button
      {...rest}
      style={{ touchAction: 'manipulation', ...style }}
      onPointerDown={(e) => {
        tapped.current = false;
        start.current = e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
      }}
      // Le navigateur a pris la main pour faire défiler : ce n'est pas un toucher.
      onPointerCancel={() => { start.current = null; }}
      onPointerUp={(e) => {
        const s = start.current;
        if (!s || s.id !== e.pointerId) return;
        start.current = null;
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > MAX_MOVE) return;
        lastTap = performance.now();
        tapped.current = true;
        onTap();
      }}
      // Annuler la fin du toucher empêche le navigateur de fabriquer le `click`.
      onTouchEnd={(e) => {
        if (tapped.current && e.cancelable) e.preventDefault();
        tapped.current = false;
      }}
      // Filet de sécurité si un écho passe quand même.
      onClick={() => {
        if (performance.now() - lastTap > ECHO_MS) onTap();
      }}
    />
  );
}
