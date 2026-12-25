import type { AppData, DayMeasures, Exercise } from '@/types';
import type { DayTotals, Macros } from '@/lib/nutrition';
import { parseKey, addDays, dateKey } from '@/lib/utils';
import { dayTypeFor, sportStatus, workoutsForDay } from '@/lib/workouts';
import { activitiesOf, statusOf } from '@/lib/agenda';
import { dayTotals, macrosOf } from '@/lib/nutrition';
import { measuresLine, measuresSummary } from '@/lib/measures';

/** Échappe les caractères HTML d'une valeur utilisateur avant interpolation. */
function escapeHtml(v: string): string {
  return v
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Impression via iframe caché + srcdoc, à la place de window.open +
 * document.write : window.open est fréquemment bloqué en PWA standalone iOS
 * (popup), et document.write est déprécié. L'iframe s'imprime dans le
 * contexte de la page, sans popup, puis est retiré.
 */
function printHtml(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.srcdoc = html;
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.warn('Impression impossible :', e);
    }
    // Laisse le temps au dialogue d'impression de capturer le contenu.
    setTimeout(() => iframe.remove(), 60_000);
  };
  document.body.appendChild(iframe);
}

export function exportNutritionPDF(
  data: AppData,
  dts: ({ key: string } & DayTotals)[],
  weekTotal: Macros,
  loggedDays: number,
  avg: number,
  wkLabel: string
): void {
  const p = data.profile || {};
  const name = escapeHtml(p.name || 'Utilisateur');
  const today = new Date().toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  const labels = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

  const rows = dts.map((d, i) => `
    <tr style="background:${i % 2 ? '#f9f9f9' : '#fff'}">
      <td>${labels[i]} ${parseKey(d.key).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</td>
      <td>${d.logged ? Math.round(d.grand.kcal) : '-'}</td>
      <td>${d.logged ? Math.round(d.grand.p) + 'g' : '-'}</td>
      <td>${d.logged ? Math.round(d.grand.c) + 'g' : '-'}</td>
      <td>${d.logged ? Math.round(d.grand.f) + 'g' : '-'}</td>
    </tr>`).join('');

  const workouts = dts.map((d, i) => {
    const dayD = data.days[d.key] || {};
    const dh = dayD.habits && !Array.isArray(dayD.habits) ? dayD.habits : {};
    return `<tr style="background:${i % 2 ? '#f9f9f9' : '#fff'}"><td>${labels[i]}</td><td>${dh['sport'] ? '✓' : '✗'}</td></tr>`;
  }).join('');

  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Bilan Ma Discipline</title>
  <style>body{font-family:system-ui,sans-serif;color:#222;padding:32px;max-width:700px;margin:0 auto;}
  h1{color:#FF7A45;margin-bottom:4px;}h2{color:#FF7A45;margin-top:24px;border-bottom:2px solid #eee;padding-bottom:6px;}
  table{width:100%;border-collapse:collapse;margin-top:12px;}
  th{background:#FF7A45;color:#fff;padding:8px 12px;text-align:left;font-size:13px;}
  td{padding:7px 12px;font-size:13px;}
  .stat{display:inline-block;background:#f3f3f3;border-radius:12px;padding:10px 20px;margin:6px;text-align:center;}
  .stat-val{font-size:24px;font-weight:800;color:#FF7A45;}
  .stat-lbl{font-size:11px;color:#888;}
  .footer{margin-top:32px;font-size:11px;color:#aaa;border-top:1px solid #eee;padding-top:12px;}
  </style></head><body>
  <h1>📊 Bilan Ma Discipline</h1>
  <p style="color:#888;font-size:13px;">Généré le ${today} · ${name}</p>
  <p><strong>${wkLabel}</strong></p>
  <h2>Résumé nutrition</h2>
  <div>
    <div class="stat"><div class="stat-val">${Math.round(weekTotal.kcal)}</div><div class="stat-lbl">kcal total semaine</div></div>
    <div class="stat"><div class="stat-val">${Math.round(avg)}</div><div class="stat-lbl">kcal/jour (moy.)</div></div>
    <div class="stat"><div class="stat-val">${loggedDays}</div><div class="stat-lbl">jours suivis</div></div>
    <div class="stat"><div class="stat-val">${Math.round(weekTotal.p)}g</div><div class="stat-lbl">Protéines</div></div>
    <div class="stat"><div class="stat-val">${Math.round(weekTotal.c)}g</div><div class="stat-lbl">Glucides</div></div>
    <div class="stat"><div class="stat-val">${Math.round(weekTotal.f)}g</div><div class="stat-lbl">Lipides</div></div>
  </div>
  <h2>Détail journalier</h2>
  <table><thead><tr><th>Jour</th><th>Calories</th><th>Protéines</th><th>Glucides</th><th>Lipides</th></tr></thead><tbody>${rows}</tbody></table>
  <h2>Sport réalisé</h2>
  <table><thead><tr><th>Jour</th><th>Sport</th></tr></thead><tbody>${workouts}</tbody></table>
  <div class="footer">Document généré par Ma Discipline · Point de santé personnel</div>
  </body></html>`;

  printHtml(html);
}

interface WorkoutRef {
  name: string;
  items: Exercise[];
  fixedDuration?: string;
}

export function exportForClaude(data: AppData, startKey: string, endKey: string): string {
  const p = data.profile || {};
  const name = p.name || 'Opérateur';
  const goals = p.goals || '';
  const targets = data.targets || {};

  const days: string[] = [];
  for (let k = startKey; k <= endKey; k = addDays(k, 1)) days.push(k);

  const today = dateKey();
  const workoutRefs = new Map<string, WorkoutRef>();

  const dayLines: string[] = [];
  let totalKcal = 0, totalP = 0, totalC = 0, totalF = 0;
  let loggedCount = 0, sportCount = 0, offCount = 0;
  let totalWater = 0, waterDays = 0;
  const habitList = data.habits || [];
  const measuresList: (DayMeasures | undefined)[] = [];
  // Agrégat des aliments consommés sur la période : id → quantité totale.
  // Permet à l'analyse (Claude) de relier les macros aux aliments réels.
  const foodQty = new Map<string, number>();

  for (const k of days) {
    if (k > today) continue;
    const d = parseKey(k);
    const label = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
    const type = dayTypeFor(data, k);
    const typeLabel = type === 'train' ? 'Séance' : type === 'recup' ? 'Récup' : 'Repos';
    const target = targets[type] || targets.train || 2400;

    const dt = dayTotals(data, k);
    const dayEntry = data.days?.[k] || {};
    const habits = dayEntry.habits && !Array.isArray(dayEntry.habits) ? dayEntry.habits : {};

    const sportDone = Boolean(habits['sport']);
    if (sportDone) sportCount++;
    // La frise prime sur la semaine type : un jour « off » n'est pas une
    // séance ratée. S'il y a eu du sport quand même, il compte normalement.
    const isOff = sportStatus(data, k) === 'off';
    if (isOff && !sportDone) offCount++;

    // Cumul des quantités d'aliments du jour (tous repas confondus).
    const dayMeals: Partial<Record<string, { id: string; qty: number }[]>> = dayEntry.meals || {};
    for (const arr of Object.values(dayMeals)) {
      for (const e of arr || []) {
        foodQty.set(e.id, (foodQty.get(e.id) || 0) + e.qty);
      }
    }

    const wods = workoutsForDay(data, k);
    const wodNames: string[] = [];
    for (const w of wods) {
      workoutRefs.set(w.id, {
        name: w.name,
        items: w.items || [],
        fixedDuration: w.name.toLowerCase().includes('règle') ? '1h30 · 100 burpees' : undefined,
      });
      wodNames.push(w.name);
    }

    let line = `\n--- ${label} | ${isOff ? 'Semaine off' : typeLabel} ---`;
    const frise = [
      statusOf(data.agenda, k)?.label,
      ...activitiesOf(data.agenda, k).map((a) => a.label),
    ].filter(Boolean);
    if (frise.length) line += `\nContexte : ${frise.join(', ')}`;
    if (wodNames.length && !(isOff && !sportDone)) line += `\nWorkout : ${wodNames.join(' + ')}`;
    if (dt.logged) {
      const vqr = Math.round((dt.grand.kcal / target) * 100);
      line += `\nCalories : ${Math.round(dt.grand.kcal)} kcal (VQR ${vqr}% · objectif ${target})`;
      line += `\nProtéines : ${Math.round(dt.grand.p)}g | Glucides : ${Math.round(dt.grand.c)}g | Lipides : ${Math.round(dt.grand.f)}g`;
      totalKcal += dt.grand.kcal; totalP += dt.grand.p; totalC += dt.grand.c; totalF += dt.grand.f;
      loggedCount++;
    } else {
      line += `\nNutrition : non renseignée`;
    }
    line += `\nSport : ${sportDone ? '✓' : isOff ? 'repos prévu (off)' : '✗'}`;
    // Absence de saisie = « rien d'écrit », jamais 0 : l'analyse ne doit pas
    // confondre un oubli de saisie avec une vraie valeur nulle.
    if (dayEntry.water) {
      line += `\nEau : ${dayEntry.water} L`;
      totalWater += dayEntry.water;
      waterDays++;
    }
    const mLine = measuresLine(dayEntry.measures);
    if (mLine) line += `\nMesures : ${mLine}`;
    measuresList.push(dayEntry.measures);
    const doneHabits = habitList.filter((h) => habits[h.id]);
    if (doneHabits.length) {
      const missed = habitList.filter((h) => !habits[h.id]);
      line += `\nHabitudes : ${doneHabits.length}/${habitList.length} · faites : ${doneHabits.map((h) => h.label).join(', ')}`;
      if (missed.length) line += ` · non cochées : ${missed.map((h) => h.label).join(', ')}`;
    }
    const note = (dayEntry.note || '').trim();
    if (note) line += `\nNote : ${note.replace(/\s*\n\s*/g, ' / ')}`;
    dayLines.push(line);
  }

  const avgKcal = loggedCount ? Math.round(totalKcal / loggedCount) : 0;
  const avgP = loggedCount ? Math.round(totalP / loggedCount) : 0;
  const avgC = loggedCount ? Math.round(totalC / loggedCount) : 0;
  const summaryLines = [
    ...(waterDays ? [`Eau moy : ${(totalWater / waterDays).toFixed(2)} L · ${waterDays} jour${waterDays > 1 ? 's' : ''}`] : []),
    ...measuresSummary(measuresList),
  ];
  const avgF = loggedCount ? Math.round(totalF / loggedCount) : 0;
  // Jours off sans sport exclus : ils ne doivent pas plomber la régularité.
  const activeDays = days.filter((k) => k <= today).length - offCount;

  // Liste des aliments consommés sur la période, quantités totales + macros,
  // triée par apport calorique décroissant (les gros contributeurs d'abord).
  const allFoods = data.customFoods || [];
  const foodLines = Array.from(foodQty.entries())
    .map(([id, qty]) => {
      const f = allFoods.find((x) => x.id === id);
      if (!f) return null;
      const m = macrosOf(f, qty);
      const qtyLabel = f.unit === 'g' ? `${Math.round(qty)} g` : `${qty}×`;
      return {
        kcal: m.kcal,
        text: `- ${f.name} : ${qtyLabel} · ${Math.round(m.kcal)} kcal · P ${Math.round(m.p)}g / G ${Math.round(m.c)}g / L ${Math.round(m.f)}g`,
      };
    })
    .filter((x): x is { kcal: number; text: string } => x !== null)
    .sort((a, b) => b.kcal - a.kcal)
    .map((x) => x.text);

  const startLabel = parseKey(startKey).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const endLabel = parseKey(endKey).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  const annexLines: string[] = [];
  for (const [, w] of workoutRefs) {
    let wLine = `\n${w.name}${w.fixedDuration ? ` (${w.fixedDuration})` : ''}`;
    const exercises = w.items.map((it) => it.name).filter(Boolean).join(', ');
    if (exercises) wLine += `\n→ ${exercises}`;
    annexLines.push(wLine);
  }

  return `=== BILAN MA DISCIPLINE ===
Opérateur : ${name}
Période : ${startLabel} → ${endLabel}
Objectifs : ${goals || 'non renseignés'}
Objectifs caloriques : séance ${targets.train || 2400} kcal | repos ${targets.repos || 1800} kcal | récup ${targets.recup || 2100} kcal
${dayLines.join('\n')}

=== MOYENNES SUR LA PÉRIODE ===
Calories moy (jours renseignés) : ${avgKcal} kcal
Protéines moy : ${avgP}g | Glucides moy : ${avgC}g | Lipides moy : ${avgF}g
Sport : ${sportCount}/${activeDays} jours${offCount ? ` (+ ${offCount} off, non comptés)` : ''}${summaryLines.length ? '\n' + summaryLines.join('\n') : ''}
${foodLines.length ? `\n=== ALIMENTS CONSOMMÉS SUR LA PÉRIODE (quantités totales) ===\n${foodLines.join('\n')}\n` : ''}${annexLines.length ? `\n=== ANNEXE — CONTENU DES WORKOUTS ===${annexLines.join('\n')}` : ''}

=== CONSIGNE POUR CLAUDE ===
Analyse ce bilan (nutrition, régularité sportive, récupération, cohérence avec mes objectifs).
Croise les mesures (poids, pas, sommeil, pouls au repos) avec la nutrition et le sport.
Pas, sommeil et pouls viennent d'une bague connectée d'entrée de gamme : raisonne en
moyennes, pas sur un jour isolé. Une donnée absente = non saisie, pas zéro.
Si tu recommandes d'ajuster mes objectifs caloriques ou d'hydratation, termine
ta réponse par ce bloc EXACT (une valeur par ligne, uniquement les lignes à
modifier) — je le collerai dans l'app pour appliquer les ajustements :
=== AJUSTEMENTS MA DISCIPLINE ===
train: <kcal jour de séance>
recup: <kcal jour de récup>
repos: <kcal jour de repos>
eau: <litres par jour>
note: <résumé de ta recommandation en une ligne>

---
Généré par Ma Discipline · ${new Date().toLocaleDateString('fr-FR')}`;
}
