(() => {
const jour = s => midi(s);
const moins = n => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const somme = l => l.reduce((t, x) => t + x, 0);
const nb = x => (Math.round(x * 10) / 10).toLocaleString('fr-CA');
const mmss = s => { s = Math.round(s); return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`; };
const hms = s => `${Math.floor(s/3600)} h ${String(Math.floor(s%3600/60)).padStart(2,'0')}`;
const court = s => jour(s).toLocaleDateString('fr-CA', { day:'numeric', month:'short', year:'2-digit' });
const lundi = s => { const d = jour(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
const actif = s => s.type !== 'OFF';

function graphique(titre, pts, fmt = nb, barres) {
  if (!pts.length) return '';
  const v = pts.map(p => p[1]), max = Math.max(...v), min = barres ? 0 : Math.min(...v);
  const t = pts.map(p => +jour(p[0])), t0 = t[0], duree = t[t.length-1] - t0;
  const x = i => barres ? 4 + i * 312 / pts.length : duree ? 4 + (t[i] - t0) / duree * 312 : 160;
  const y = n => max === min ? 50 : 94 - (n - min) / (max - min) * 88;
  const dit = p => `<title>${court(p[0])} : ${fmt(p[1])}</title>`;
  const forme = barres
    ? pts.map((p, i) => `<rect x="${x(i)}" y="${y(p[1])}" width="${Math.max(312 / pts.length - 1, 1)}" height="${94 - y(p[1])}">${dit(p)}</rect>`).join('')
    : `<polyline points="${pts.map((p, i) => `${x(i)},${y(p[1])}`).join(' ')}"/>` + pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p[1])}" r="3">${dit(p)}</circle>`).join('');
  return `<figure class="graph"><figcaption>${net(titre)}<small>min ${fmt(Math.min(...v))}, max ${fmt(max)}</small></figcaption>
    <svg viewBox="0 0 320 100" role="img" aria-label="${net(titre)}">${forme}</svg>
    <div><span>${court(pts[0][0])}</span><span>${court(pts[pts.length-1][0])}</span></div></figure>`;
}

// pts : [date, valeur, poidsDeMoyenne] en ordre de date ; bas = une valeur plus petite est meilleure
function fiche(titre, pts, fmt = nb, bas) {
  if (!pts.length) return '';
  const moy = l => l.length ? somme(l.map(p => p[1] * (p[2] || 1))) / somme(l.map(p => p[2] || 1)) : null;
  const d30 = moins(29), d60 = moins(59);
  const a = moy(pts.filter(p => p[0] >= d30)), b = moy(pts.filter(p => p[0] >= d60 && p[0] < d30));
  let tendance = 'pas assez de données';
  if (a !== null && b) {
    const pc = Math.round((a - b) / b * 100);
    tendance = pc === 0 ? 'stable' : `${(bas ? pc < 0 : pc > 0) ? 'en progrès' : 'en baisse'} (${pc > 0 ? '+' : ''}${pc} %)`;
  }
  const v = pts.map(p => p[1]), ou = n => n === null ? '—' : fmt(n);
  const lignes = [['Record', fmt(bas ? Math.min(...v) : Math.max(...v))], ['Moyenne totale', fmt(moy(pts))],
    ['30 derniers jours', ou(a)], ['30 jours avant', ou(b)], ['Tendance', tendance],
    ['Dernière valeur', fmt(v[v.length-1])], ['Entrées', v.length]];
  return `<details class="fiche"><summary>${net(titre)}<span>${fmt(v[v.length-1])}</span></summary><dl>${lignes.map(([k, x]) => `<dt>${k}</dt><dd>${x}</dd>`).join('')}</dl></details>`;
}

window.statistiques = (zone, seances, exos, retour) => {
  const s = [...seances].sort((a, b) => a.date.localeCompare(b.date));
  const course = s.filter(x => actif(x) && x.type.includes('Course'));
  const dist = course.filter(x => +x.distance > 0).map(x => [x.date, +x.distance]);
  const allure = course.filter(x => x.allure > 0).map(x => [x.date, x.allure, +x.distance || 1]);
  const temps = somme(course.map(x => (+x.distance || 0) * (x.allure || 0)));
  const kmTemps = somme(course.filter(x => x.allure > 0).map(x => +x.distance || 0));

  const semaines = new Map();
  if (s.length) for (const d = jour(lundi(s[0].date)); iso(d) <= iso(new Date()); d.setDate(d.getDate() + 7)) semaines.set(iso(d), { km: 0, jours: 0, reps: 0 });
  s.filter(actif).forEach(x => {
    const w = semaines.get(lundi(x.date)); if (!w) return;
    w.jours++; w.km += +x.distance || 0;
    for (const [n, l] of Object.entries(x.exos)) if (exos.find(e => e.nom === n)?.mesure !== 'sec') w.reps += somme(l.map(v => v[0]));
  });
  const sem = [...semaines];
  const passes = s.filter(x => x.date <= iso(new Date()));
  const depuis = passes.length ? Math.round((jour(iso(new Date())) - jour(passes[0].date)) / 864e5) + 1 : 0;

  let fiches = fiche('Distance (km)', dist) + fiche('Allure (min/km)', allure, mmss, true);
  let graphs = graphique('Distance (km)', dist) + graphique('Allure (min/km), plus bas = plus rapide', allure, mmss);
  for (const ex of exos) {
    const l = s.filter(x => actif(x) && x.exos[ex.nom]);
    const total = l.map(x => [x.date, somme(x.exos[ex.nom].map(v => v[0]))]);
    const lb = l.map(x => [x.date, Math.max(...x.exos[ex.nom].map(v => v[1] || 0))]).filter(p => p[1] > 0);
    const titre = `${ex.nom} (${ex.mesure})`;
    fiches += fiche(titre, total) + fiche(`${ex.nom} (lb)`, lb);
    graphs += graphique(titre, total) + graphique(`${ex.nom} (lb)`, lb);
  }

  const tuiles = [['Jours actifs', s.filter(actif).length], ['Jours OFF', s.length - s.filter(actif).length],
    ['Sans entrée', Math.max(depuis - passes.length, 0)], ['Distance totale', `${nb(somme(dist.map(p => p[1])))} km`],
    ['Temps de course', hms(temps)], ['Allure moyenne', kmTemps ? `${mmss(temps / kmTemps)}/km` : '—']];
  zone.innerHTML = `<div class="barre"><button class="discret" data-retour>‹ Séances</button></div>
    ${s.length ? `<dl class="tuiles">${tuiles.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    <h2>Par exercice</h2>${fiches}
    <h2>Graphiques</h2><div class="graphs">${graphique('Km par semaine', sem.map(([d, w]) => [d, w.km]), nb, true)}${graphique('Jours actifs par semaine', sem.map(([d, w]) => [d, w.jours]), nb, true)}${graphs}</div>
    <h2>Résumé par semaine</h2><table class="semaines"><tr><th>Semaine du</th><th>Jours</th><th>Km</th><th>Reps</th></tr>
    ${sem.reverse().map(([d, w]) => `<tr><td>${court(d)}</td><td>${w.jours}</td><td>${nb(w.km)}</td><td>${nb(w.reps)}</td></tr>`).join('')}</table>`
    : '<p class="vide">Ajoute une séance pour voir tes statistiques.</p>'}`;
  zone.querySelector('[data-retour]').onclick = retour;
};
})();
