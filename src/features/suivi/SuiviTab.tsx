import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import type { AppData } from '@/types';
import type { AppDataPatch } from '@/lib/useAppData';
import { DEFAULT_ACTIVITIES, DEFAULT_RDV_TYPES, DEFAULT_STATUSES } from '@/lib/defaults';
import { activitiesOf, anniversariesOf, anniversaryDaySet, eventsOf, perfectStreak, ratioOfDay, statusOf } from '@/lib/agenda';
import { sportStatus } from '@/lib/workouts';
import { addDays, calendarDiff, calendarSpanLabel, parseKey, sameFlat } from '@/lib/utils';
import { useSelectedDay } from '@/lib/useToday';
import { formatEuros, savingsTotal } from '@/lib/savings';
import { useTheme } from '@/shared/theme/ThemeProvider';
import { Icon } from '@/shared/ui';
import { DayPanel } from './DayPanel';

export interface SuiviTabProps {
  data: AppData;
  update: (patch: AppDataPatch) => void;
  today: string;
  openSettings: () => void;
}

const ROWH = 38;
const LANEW = 7;

interface RowData {
  k: string;
  label1: string; // ex. "lun."
  label2: string; // ex. "3 juin"
  bg: string;
  txt: string;
  cycColor: string;
  perfect: boolean;
  hasOpenTodos: boolean;
  isToday: boolean;
  evtColors: string[]; // jusqu'à 2 pastilles d'événements
  actColors: string[]; // une entrée par activité globale (couleur ou 'transparent')
  hasAnniv: boolean; // au moins un anniversaire ce jour-là (point doré)
}

/**
 * Une ligne de la frise. Mémoïsée : ne se re-rend que si ses props primitives
 * changent réellement (sélection, contenu du jour). Cocher une habitude ou
 * sélectionner un autre jour ne re-rend donc plus les 60+ lignes, seulement
 * celles concernées — ce qui élimine les freezes de la frise.
 */
const FriseRow = memo(function FriseRow({
  row,
  isSel,
  rowH,
  laneW,
  gold,
  onSelect,
  rowRef,
}: {
  row: RowData;
  isSel: boolean;
  rowH: number;
  laneW: number;
  gold: string;
  onSelect: (k: string) => void;
  rowRef: ((el: HTMLButtonElement | null) => void) | null;
}) {
  return (
    <button
      ref={rowRef}
      id={'day-' + row.k}
      onClick={() => onSelect(row.k)}
      className="w-full flex items-center gap-1"
      style={{
        height: rowH,
        background: row.bg,
        outline: isSel ? `2px solid ${gold}` : 'none',
        outlineOffset: '-2px',
        // Lignes hors écran : ni mises en page ni peintes.
        contentVisibility: 'auto',
        containIntrinsicSize: `auto ${rowH}px`,
        borderBottom: `1px solid var(--c-line)`,
      }}
    >
      <span className="flex-shrink-0 self-stretch" style={{ width: laneW, background: row.cycColor }} />
      <span className="text-[10px] leading-tight text-left flex-1 min-w-0 pl-1.5" style={{ color: row.txt }}>
        {row.label1}
        <br />
        {row.label2}
      </span>
      <span className="flex flex-col items-center justify-center gap-0.5 flex-shrink-0" style={{ width: 10 }}>
        {row.hasAnniv && <span className="w-1.5 h-1.5 rounded-full" style={{ background: gold }} />}
        {row.perfect && <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--c-ok)' }} />}
        {row.evtColors.map((c, i) => (
          <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: c }} />
        ))}
        {row.hasOpenTodos && <span style={{ fontSize: 7, lineHeight: 1 }}>❗</span>}
      </span>
      <span className="flex items-stretch flex-shrink-0 self-stretch" style={{ gap: 2, paddingRight: 2 }}>
        {row.actColors.map((c, i) => (
          <span key={i} style={{ width: laneW, background: c }} />
        ))}
      </span>
    </button>
  );
});

export function SuiviTab({ data, update, today, openSettings }: SuiviTabProps) {
  const { C, dawn, glowShadow } = useTheme();
  // Compteur sans alcool : écart CALENDAIRE réel entre la date de départ et
  // `today` (useToday, réactif à minuit). Avant : mois = 30 j et an = 365 j,
  // d'où un décalage avec le calendrier. Le total en jours est affiché dès
  // qu'il y a au moins un mois, pour pouvoir le vérifier d'un coup d'œil.
  const dfStart = (data.drinkfree && data.drinkfree.start) || today;
  const drinkSpan = calendarDiff(dfStart, today);
  const driLabel =
    calendarSpanLabel(drinkSpan) +
    (drinkSpan.years > 0 || drinkSpan.months > 0 ? ` (${drinkSpan.total} j)` : '');
  // Compteur d'épargne (désactivé = null/absent). `today` est réactif à minuit,
  // donc le total passe tout seul à l'occurrence suivante.
  const savings = data.savingsCounter || null;
  const savingsLabel = savings ? (savings.label || '').trim() || 'Épargne' : '';
  const savingsValue = savings ? formatEuros(savingsTotal(savings, today)) : '';
  // Année et "aujourd'hui" dérivés de la prop `today` (useToday) et non plus
  // de new Date()/dateKey() au render : le streak et la frise suivent le
  // passage de minuit même si la PWA reste ouverte plusieurs jours.
  const Y = parseKey(today).getFullYear();

  const streak = useMemo(
    () => perfectStreak(data, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.days, data.habits, today]
  );

  const agenda = data.agenda || {
    statuses: DEFAULT_STATUSES,
    activities: DEFAULT_ACTIVITIES,
    rdvTypes: DEFAULT_RDV_TYPES,
    periods: [],
    events: [],
  };
  const statuses = agenda.statuses || [];
  const activities = agenda.activities || [];
  const rdvTypes = agenda.rdvTypes || [];
  const [selectedDay, setSelectedDay] = useSelectedDay(today);
  const days = useMemo(() => {
    const start = addDays(today, -60);
    const end = `${Y + 1}-12-31`;
    const ds: string[] = [];
    for (let k = start; k <= end; k = addDays(k, 1)) ds.push(k);
    return ds;
  }, [today, Y]);

  // Libellés de date : coûteux à formater et identiques toute la journée.
  const labels = useMemo(() => {
    const wd = new Intl.DateTimeFormat('fr-FR', { weekday: 'short' });
    const mo = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
    return days.map((k) => {
      const d = parseKey(k);
      return { label1: wd.format(d), label2: `${d.getDate()} ${mo.format(d)}`, wknd: [0, 6].includes(d.getDay()) };
    });
  }, [days]);
  const prevRows = useRef(new Map<string, RowData>());

  // Pré-calcul de toutes les données d'affichage de la frise (une passe).
  // Ne se recalcule que si les données, l'agenda, les jours ou le thème
  // changent — pas à chaque sélection de jour. Chaque ligne reçoit ensuite
  // des primitives stables, ce qui permet à React.memo de faire son travail.
  const rows = useMemo<RowData[]>(() => {
    const annivSet = anniversaryDaySet(data);
    const out = days.map((k, i) => {
      const { label1, label2, wknd } = labels[i];
      const st = statusOf(agenda, k);
      const perfect = ratioOfDay(data, k) >= 1 && k <= today;
      const isToday = k === today;
      const sport = sportStatus(data, k);
      const evts = eventsOf(agenda, k);
      const dayActs = activitiesOf(agenda, k);
      const cycColor = sport === 'actif' ? C.ok : sport === 'off' ? '#46405C' : 'transparent';
      const bg = wknd ? C.surf2 : st ? st.color : C.night;
      const txt = !wknd && st ? '#1A1206' : isToday ? C.gold : k < today ? C.text : C.dim;
      const dayData = data.days[k] || {};
      const dayTodos: { done: boolean }[] = dayData.todos || [];
      const hasOpenTodos = dayTodos.some((t) => !t.done);
      // La couleur affichée est TOUJOURS celle de la catégorie (rdvTypes) si le
      // RDV en a une : ainsi, changer la couleur d'une catégorie dans les
      // réglages se répercute immédiatement sur tous les RDV existants.
      // e.color (figée à la création) ne sert que de repli pour les RDV sans
      // catégorie ou dont la catégorie a été supprimée.
      const evtColors = evts
        .slice(0, 2)
        .map((e) => (e.typeId && rdvTypes.find((r) => r.id === e.typeId)?.color) || e.color || '#FFC24B');
      const actColors = activities.map((a) =>
        dayActs.some((x) => x.id === a.id) ? a.color : 'transparent'
      );
      const row: RowData = {
        k,
        label1,
        label2,
        bg,
        txt,
        cycColor,
        perfect,
        hasOpenTodos,
        isToday,
        evtColors,
        actColors,
        hasAnniv: annivSet.has(k.slice(5, 10)),
      };
      // Ligne inchangée → même objet qu'avant : c'est ce qui permet à
      // React.memo de ne redessiner que les jours réellement modifiés.
      const before = prevRows.current.get(k);
      return before && sameFlat(before, row) ? before : row;
    });
    prevRows.current = new Map(out.map((r) => [r.k, r]));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, labels, data, agenda, activities, today, C]);

  const handleSelectDay = useCallback((k: string) => setSelectedDay(k), [setSelectedDay]);
  const todayRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    todayRef.current?.scrollIntoView({ block: 'start' });
  }, [today]);
  const setTodayRef = useCallback((el: HTMLButtonElement | null) => { todayRef.current = el; }, []);

  const findNextDay = (pred: (k: string) => boolean): string | null => {
    const i0 = days.indexOf(selectedDay);
    const start = i0 === -1 ? days.indexOf(today) : i0;
    if (start === -1) return null;
    for (let i = start + 1; i < days.length; i++) {
      if (pred(days[i])) return days[i];
    }
    for (let i = 0; i <= start; i++) {
      if (pred(days[i])) return days[i];
    }
    return null;
  };
  const scrollToDay = (k: string | null) => {
    if (!k) return;
    setSelectedDay(k);
    requestAnimationFrame(() => {
      const el = document.getElementById('day-' + k);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
  };
  const goToStatus = (catId: string) =>
    scrollToDay(findNextDay((k) => {
      const s = statusOf(agenda, k);
      return Boolean(s && s.id === catId);
    }));
  const goToActivity = (catId: string) =>
    scrollToDay(findNextDay((k) => activitiesOf(agenda, k).some((a) => a.id === catId)));
  const goToCycle = (catId: string) => scrollToDay(findNextDay((k) => sportStatus(data, k) === catId));
  const goToPerfect = () => scrollToDay(findNextDay((k) => k <= today && ratioOfDay(data, k) >= 1));
  const goToAnniv = () => scrollToDay(findNextDay((k) => anniversariesOf(data, k).length > 0));
  const goToRdv = (catId: string) =>
    scrollToDay(findNextDay((k) => eventsOf(agenda, k).some((e) => e.typeId === catId)));

  return (
    <div
      className="flex flex-col"
      style={{ height: 'calc(100dvh - env(safe-area-inset-top) - env(safe-area-inset-bottom) - 64px)' }}
    >
      <div className="flex-shrink-0 px-5 pb-3" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 20px)' }}>
        <div className="flex items-start justify-between">
          <h1 className="text-2xl font-extrabold tracking-tight">Tableau de bord</h1>
          <button onClick={openSettings} className="p-2 rounded-full" style={{ background: C.surf }}>
            <Icon name="gear" size={18} color={C.dim} />
          </button>
        </div>
        <div className="flex items-center justify-between mb-2">
          <div>
            <div className="text-xs">
              <span className="tracking-widest uppercase" style={{ color: C.gold }}>
                Sans alcool
              </span>{' '}
              <span style={{ color: C.dim }}>· {driLabel}</span>
              {streak > 0 && (
                <span style={{ color: C.dim }}>
                  {' '}
                  · série {streak} j
                </span>
              )}
            </div>
            {savings && (
              <div className="text-xs mt-0.5">
                <span className="tracking-widest uppercase" style={{ color: C.gold }}>
                  {savingsLabel}
                </span>{' '}
                <span className="tabular-nums" style={{ color: C.dim }}>
                  · {savingsValue}
                </span>
              </div>
            )}
          </div>
          <button
            onClick={() => scrollToDay(today)}
            className="flex items-center gap-1 text-xs font-bold tabular-nums px-2.5 py-1 rounded-full"
            style={{ color: '#1A1206', background: dawn, boxShadow: glowShadow() }}
          >
            <Icon name="calendar" size={13} /> Aujourd'hui
          </button>
        </div>

        <div className="flex items-center gap-2 mb-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          <span className="text-[9px] tracking-widest uppercase flex-shrink-0" style={{ color: C.dim, width: 50 }}>
            Statuts
          </span>
          {statuses.map((s) => (
            <button
              key={s.id}
              onClick={() => goToStatus(s.id)}
              className="px-2 py-1 rounded-full text-[10px] font-semibold flex-shrink-0 whitespace-nowrap"
              style={{ background: s.color, color: '#1A1206' }}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 mb-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          <span className="text-[9px] tracking-widest uppercase flex-shrink-0" style={{ color: C.dim, width: 50 }}>
            Cycle
          </span>
          <button
            onClick={() => goToCycle('actif')}
            className="px-2 py-1 rounded-full text-[10px] flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
            style={{ background: C.surf, border: `1px solid ${C.line}` }}
          >
            <span className="rounded-sm" style={{ width: 5, height: 12, background: C.ok }} />
            actif
          </button>
          <button
            onClick={() => goToCycle('off')}
            className="px-2 py-1 rounded-full text-[10px] flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
            style={{ background: C.surf, border: `1px solid ${C.line}` }}
          >
            <span className="rounded-sm" style={{ width: 5, height: 12, background: '#46405C' }} />
            off
          </button>
          <button
            onClick={goToPerfect}
            className="px-2 py-1 rounded-full text-[10px] flex items-center gap-1 flex-shrink-0 whitespace-nowrap"
            style={{ background: C.surf, border: `1px solid ${C.line}` }}
          >
            <span className="w-2 h-2 rounded-full" style={{ background: C.ok }} />
            parfaite
          </button>
          <button
            onClick={goToAnniv}
            className="px-2 py-1 rounded-full text-[10px] flex items-center gap-1 flex-shrink-0 whitespace-nowrap"
            style={{ background: C.surf, border: `1px solid ${C.line}` }}
          >
            <span className="w-2 h-2 rounded-full" style={{ background: C.gold }} />
            anniv.
          </button>
        </div>
        <div className="flex items-center gap-2 mb-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          <span className="text-[9px] tracking-widest uppercase flex-shrink-0" style={{ color: C.dim, width: 50 }}>
            Périodes
          </span>
          {activities.map((a) => (
            <button
              key={a.id}
              onClick={() => goToActivity(a.id)}
              className="px-2 py-1 rounded-full text-[10px] flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
              style={{ background: C.surf, border: `1px solid ${a.color}` }}
            >
              <span className="w-2 h-2 rounded-full" style={{ background: a.color }} />
              {a.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
          <span className="text-[9px] tracking-widest uppercase flex-shrink-0" style={{ color: C.dim, width: 50 }}>
            RDV
          </span>
          {rdvTypes.length === 0 && (
            <span className="text-[10px]" style={{ color: C.dim }}>
              Configure tes catégories dans Réglages → Tableau de bord
            </span>
          )}
          {rdvTypes.map((r) => (
            <button
              key={r.id}
              onClick={() => goToRdv(r.id)}
              className="px-2 py-1 rounded-full text-[10px] flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap"
              style={{ background: C.surf, border: `1px solid ${r.color}` }}
            >
              <span className="w-2 h-2 rounded-full" style={{ background: r.color }} />
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden" style={{ borderTop: `1px solid ${C.line}` }}>
        <div className="overflow-y-auto flex-shrink-0" style={{ width: 74 + (activities.length + 1) * (LANEW + 2) + 14 }}>
          {rows.map((row) => (
            <FriseRow
              key={row.k}
              row={row}
              isSel={row.k === selectedDay}
              rowH={ROWH}
              laneW={LANEW}
              gold={C.gold}
              onSelect={handleSelectDay}
              rowRef={row.isToday ? setTodayRef : null}
            />
          ))}
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-3">
          <DayPanel data={data} update={update} dayKey={selectedDay} today={today} />
        </div>
      </div>
    </div>
  );
}
