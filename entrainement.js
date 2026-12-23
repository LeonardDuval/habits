(() => {
const DEPART = [['Pompes','reps',false],['Row assis','reps',true],['Planche','sec',false],['Biceps','reps',true],['Triceps','reps',true],['Delts','reps',true]]
  .map(([nom, mesure, poids], ordre) => ({ nom, mesure, poids, ordre }));
const allureTexte = s => s ? `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}` : '';
let zone, exos = [], seances = [], ancienne = null;

const dlg = document.createElement('dialog');
dlg.innerHTML = `<form>
 <label>Date<input name="date" type="date" required></label>
 <label>Type de jour<select name="type"><option>Muscu</option><option>Course</option><option>Course + Muscu</option><option>OFF</option></select></label>
 <div class="duo course"><label>Distance (km)<input name="distance" type="number" step="0.01" min="0"></label><label>Allure (min/km)<input name="allure" placeholder="5:30" pattern="\\d{1,2}:[0-5]\\d"></label></div>
 <div class="exos"></div>
 <label>Notes<textarea name="notes" rows="2"></textarea></label>
 <p class="err" role="alert"></p>
 <div class="duo"><button>Enregistrer</button><button type="button" class="discret" data-suppr>Supprimer</button><button type="button" class="discret" data-non>Annuler</button></div>
</form>`;
document.body.append(dlg);
const f = dlg.querySelector('form'), err = f.querySelector('.err');

const serie = (x, [reps, poids] = []) => `<div class="serie"><input type="number" min="0" data-r aria-label="${x.mesure} ${net(x.nom)}" placeholder="${x.mesure}" value="${reps ?? ''}">${x.poids ? `<input type="number" min="0" step="0.5" data-p aria-label="poids en lb ${net(x.nom)}" placeholder="lb" value="${poids ?? ''}">` : ''}</div>`;
function montrer() {
  const t = f.elements.type.value;
  f.querySelector('.course').hidden = !t.includes('Course');
  f.querySelector('.exos').hidden = !t.includes('Muscu');
}
f.elements.type.onchange = montrer;

function ouvrir(s) {
  ancienne = s?.date || null;
  f.reset(); err.textContent = '';
  f.elements.date.value = s?.date || iso(new Date());
  f.elements.type.value = s?.type || 'Muscu';
  f.elements.distance.value = s?.distance ?? '';
  f.elements.allure.value = allureTexte(s?.allure);
  f.elements.notes.value = s?.notes || '';
  f.querySelector('.exos').innerHTML = exos.map((x, i) => `<fieldset data-i="${i}"><legend>${net(x.nom)}</legend>
    ${(s?.exos[x.nom] || [[]]).map(v => serie(x, v)).join('')}<button type="button" class="discret">+ série</button></fieldset>`).join('');
  f.querySelectorAll('fieldset button').forEach(b => b.onclick = () => b.insertAdjacentHTML('beforebegin', serie(exos[b.parentElement.dataset.i])));
  f.querySelector('[data-suppr]').hidden = !s;
  delete f.dataset.sur;
  montrer(); dlg.showModal();
}
f.querySelector('[data-non]').onclick = () => dlg.close();
f.querySelector('[data-suppr]').onclick = async () => {
  if (!f.dataset.sur) { f.dataset.sur = 1; err.textContent = 'Touche encore « Supprimer » pour confirmer.'; return; }
  finir(await db.from('seances').delete().eq('date', ancienne));
};
f.onsubmit = async ev => {
  ev.preventDefault();
  const e = f.elements, t = e.type.value, date = e.date.value;
  if (date !== ancienne && seances.some(s => s.date === date)) { err.textContent = 'Cette date existe déjà : modifie-la dans la liste.'; return; }
  const v = { date, type: t, notes: e.notes.value.trim() || null, distance: null, allure: null, exos: {} };
  if (t.includes('Course')) {
    v.distance = e.distance.value || null;
    const [m, s] = e.allure.value.split(':');
    v.allure = s ? m * 60 + +s : null;
  }
  if (t.includes('Muscu')) f.querySelectorAll('fieldset').forEach(fs => {
    const l = [...fs.querySelectorAll('.serie')].map(d => [+d.querySelector('[data-r]').value, +d.querySelector('[data-p]')?.value || null]).filter(x => x[0] > 0);
    if (l.length) v.exos[exos[fs.dataset.i].nom] = l;
  });
  const r = await db.from('seances').upsert(v);
  if (!r.error && ancienne && ancienne !== date) await db.from('seances').delete().eq('date', ancienne);
  finir(r);
};
function finir({ error }) {
  if (error) { err.textContent = error.message; return; }
  dlg.close(); charger();
}

async function importer(fichier) {
  try {
    if (!window.XLSX) await new Promise((ok, non) => document.head.append(Object.assign(document.createElement('script'),
      { src:'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', onload: ok, onerror: non })));
    const feuille = XLSX.read(await fichier.arrayBuffer()).Sheets.Journal;
    if (!feuille) throw new Error('Feuille « Journal » introuvable.');
    const lignes = XLSX.utils.sheet_to_json(feuille), nouveaux = new Map();
    const v = lignes.flatMap(l => {
      const type = String(l['Type de jour'] || '').trim();
      if (typeof l.Date !== 'number' || !type) return [];
      const d = XLSX.SSF.parse_date_code(l.Date), a = l['Allure (min/km)'];
      const s = { date: `${d.y}-${String(d.m).padStart(2,'0')}-${String(d.d).padStart(2,'0')}`, type,
        distance: l['Distance (km)'] || null, notes: l.Notes || null, allure: null, exos: {} };
      if (typeof a === 'number') s.allure = Math.round(a * 1440 < 60 ? a * 86400 : a * 1440);
      else if (a) { const [m, x] = String(a).split(':'); s.allure = m * 60 + +x || null; }
      for (const [titre, val] of Object.entries(l)) {
        const m = titre.match(/^(.+) \((reps|sec)\)$/);
        if (!m || !(val > 0) || type === 'OFF') continue;
        const poids = l[`${m[1]} (poids)`];
        s.exos[m[1]] = [[val, poids || null]];
        if (!exos.some(x => x.nom === m[1])) nouveaux.set(m[1], { nom: m[1], mesure: m[2], poids: poids !== undefined });
      }
      return [s];
    });
    if (!v.length || !confirm(`Importer ${v.length} jours ? Les mêmes dates seront remplacées.`)) return;
    if (nouveaux.size) { const r = await db.from('exercices').upsert([...nouveaux.values()]); if (r.error) throw r.error; }
    const { error } = await db.from('seances').upsert(v);
    if (error) throw error;
    charger();
  } catch (e) { alert('Import impossible : ' + (e.message || 'vérifie ta connexion.')); }
}

async function charger() {
  let [x, s] = await Promise.all([db.from('exercices').select('*').order('ordre'), db.from('seances').select('*').order('date', { ascending: false })]);
  const error = x.error || s.error;
  if (error) { zone.innerHTML = `<p class="vide">Erreur : ${net(error.message)} (fichier 009 exécuté ?)</p>`; return; }
  if (!x.data.length) { await db.from('exercices').upsert(DEPART); x = { data: DEPART }; }
  exos = x.data; seances = s.data; dessiner();
}

function dessiner() {
  const resume = s => [s.distance ? `${s.distance} km` : '', s.allure ? `${allureTexte(s.allure)}/km` : '',
    ...Object.entries(s.exos).map(([n, l]) => `${n} ${l.reduce((t, v) => t + v[0], 0)}`)].filter(Boolean).join(', ');
  zone.innerHTML = `<div class="barre"><button data-a>+ Séance</button><button class="discret" data-s>Statistiques</button><button class="discret" data-x>+ Exercice</button>
      <button class="discret" data-i>Importer mon Excel</button><input type="file" accept=".xlsx" hidden></div>
    ${seances.map(s => `<div class="ligne seance" data-d="${s.date}"><div><b>${dateLongue(s.date)} ${s.date.slice(0,4)}</b><small>${s.type}${resume(s) ? ' : ' + net(resume(s)) : ''}</small></div></div>`).join('') || '<p class="vide">Ajoute une séance ou importe ton Excel.</p>'}`;
  zone.querySelector('[data-s]').onclick = () => statistiques(zone, seances, exos, dessiner);
  const champ = zone.querySelector('[type=file]');
  champ.onchange = () => champ.files[0] && importer(champ.files[0]);
  zone.querySelector('[data-i]').onclick = () => champ.click();
  zone.querySelector('[data-a]').onclick = () => ouvrir(seances.find(s => s.date === iso(new Date())));
  zone.querySelector('[data-x]').onclick = async () => {
    const nom = prompt('Nom du nouvel exercice :')?.trim();
    if (!nom) return;
    const sec = confirm('Se mesure-t-il en secondes ? (OK = oui, Annuler = répétitions)');
    const { error } = await db.from('exercices').insert({ nom, mesure: sec ? 'sec' : 'reps', poids: !sec && confirm('Avec des poids ? (OK = oui)') });
    error ? alert(error.message) : charger();
  };
  zone.querySelectorAll('.seance').forEach(d => d.onclick = () => ouvrir(seances.find(s => s.date === d.dataset.d)));
}

SECTIONS.push({ id:'entrainement', nom:'Sport', titre:'Entraînement', icone:'▲', couleur:'kaki',
  afficher(z) { zone = document.createElement('div'); z.replaceChildren(zone); charger(); } });
})();
