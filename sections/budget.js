(() => {
const DEPART = ['Épicerie','Restaurant','Transport','Logement','Abonnements','École','Loisirs','Santé','Paie','Autre'];
const argent = n => (n / 100).toLocaleString('fr-CA', { style:'currency', currency:'CAD' }); // n en cents
let zone, cats = [], trans = [], mois, annuel = false;
const decaler = (m, n) => { const d = midi(m + '-01'); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };

// opérations d'un mois, abonnements compris
function duMois(m) {
  return trans.flatMap(t => {
    if (!t.recurrence) return t.date.startsWith(m) ? [t] : [];
    if (m < t.date.slice(0, 7) || (t.recurrence === 'an' && m.slice(5) !== t.date.slice(5, 7))) return [];
    const dernier = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate();
    const le = `${m}-${String(Math.min(+t.date.slice(8), dernier)).padStart(2, '0')}`;
    return t.fin && le > t.fin ? [] : [{ ...t, le }];
  });
}
const total = (l, sens) => l.filter(t => t.sens === sens).reduce((s, t) => s + Math.round(t.montant * 100), 0);

const dlg = document.createElement('dialog');
dlg.innerHTML = `<form>
 <label>Sorte<select name="sens"><option value="depense">Dépense</option><option value="entree">Entrée d’argent</option></select></label>
 <label>Montant ($)<input name="montant" type="number" step="0.01" min="0.01" inputmode="decimal" required></label>
 <label>Catégorie<select name="categorie"></select></label>
 <label>Date<input name="date" type="date" required></label>
 <label>Répétition<select name="recurrence"><option value="">Une fois</option><option value="mois">Chaque mois</option><option value="an">Chaque année</option></select></label>
 <label class="arret">Arrêté le (facultatif)<input name="fin" type="date"></label>
 <label>Note<input name="note"></label>
 <p class="err" role="alert"></p>
 <div class="duo"><button>Enregistrer</button><button type="button" class="discret" data-suppr>Supprimer</button><button type="button" class="discret" data-non>Annuler</button></div>
</form>`;
document.body.append(dlg);
const f = dlg.querySelector('form'), err = f.querySelector('.err');
let courant;
const montrer = () => f.querySelector('.arret').hidden = !f.elements.recurrence.value;
f.elements.recurrence.onchange = montrer;

function ouvrir(t) {
  courant = t; f.reset(); err.textContent = ''; delete f.dataset.sur;
  f.elements.categorie.innerHTML = '<option value="">Aucune</option>' + cats.map(c => `<option value="${net(c)}">${net(c)}</option>`).join('');
  for (const c of ['sens','montant','categorie','date','recurrence','fin','note']) if (t?.[c] != null) f.elements[c].value = t[c];
  if (!t) f.elements.date.value = iso(new Date());
  f.querySelector('[data-suppr]').hidden = !t;
  montrer(); dlg.showModal();
}
function finir({ error }) {
  if (error) { err.textContent = error.message; return; }
  dlg.close(); charger();
}
f.querySelector('[data-non]').onclick = () => dlg.close();
f.querySelector('[data-suppr]').onclick = async () => {
  if (!f.dataset.sur) { f.dataset.sur = 1; err.textContent = courant.recurrence ? 'Ceci efface aussi les mois passés (sinon, mets une date d’arrêt). Touche encore pour confirmer.' : 'Touche encore « Supprimer » pour confirmer.'; return; }
  finir(await db.from('transactions').delete().eq('id', courant.id));
};
f.onsubmit = async ev => {
  ev.preventDefault();
  const v = Object.fromEntries(new FormData(f));
  v.categorie ||= null; v.note = v.note.trim() || null; v.recurrence ||= null; v.fin = v.recurrence && v.fin || null;
  finir(await (courant ? db.from('transactions').update(v).eq('id', courant.id) : db.from('transactions').insert(v)));
};

async function charger() {
  mois ||= iso(new Date()).slice(0, 7);
  let [c, t] = await Promise.all([db.from('categories').select('*').order('nom'), db.from('transactions').select('*')]);
  const error = c.error || t.error;
  if (error) { zone.innerHTML = `<p class="vide">Erreur : ${net(error.message)} (fichier 010 exécuté ?)</p>`; return; }
  if (!c.data.length) { c = { data: DEPART.map(nom => ({ nom })) }; await db.from('categories').upsert(c.data); }
  cats = c.data.map(x => x.nom); trans = t.data; dessiner();
}

function dessiner() {
  const an = mois.slice(0, 4), moisAn = [...Array(12)].map((_, i) => `${an}-${String(i + 1).padStart(2, '0')}`);
  const l = (annuel ? moisAn.flatMap(duMois) : duMois(mois)).sort((a, b) => (b.le || b.date).localeCompare(a.le || a.date));
  const entrees = total(l, 'entree'), depenses = total(l, 'depense');
  const parCat = [...new Set(l.filter(t => t.sens === 'depense').map(t => t.categorie))]
    .map(c => [c || 'Sans catégorie', total(l.filter(t => t.categorie === c), 'depense')]).sort((a, b) => b[1] - a[1]);
  const nom = (m, options) => midi(m + '-01').toLocaleDateString('fr-CA', options);
  // barres : [étiquette, description, opérations]
  let serie;
  if (annuel) serie = moisAn.map(m => [nom(m, { month:'narrow' }), nom(m, { month:'long', year:'numeric' }), duMois(m)]);
  else { // semaines du lundi au dimanche, coupées au mois
    const dernier = new Date(+an, +mois.slice(5), 0).getDate(), bornes = [1];
    for (let j = 2; j <= dernier; j++) if (midi(`${mois}-${String(j).padStart(2, '0')}`).getDay() === 1) bornes.push(j);
    serie = bornes.map((debut, i) => {
      const fin = (bornes[i + 1] || dernier + 1) - 1;
      const o = l.filter(x => { const j = +(x.le || x.date).slice(8); return j >= debut && j <= fin; });
      return [debut === fin ? `${debut}` : `${debut}–${fin}`, `${debut} au ${fin} ${nom(mois, { month:'long' })}`, o];
    });
  }
  serie = serie.map(([court, long, o]) => [court, long, total(o, 'entree'), total(o, 'depense')]);
  const max = Math.max(1, ...serie.flatMap(x => x.slice(2))), pas = 312 / serie.length, large = Math.min(pas / 2 - 2, 22);
  const barre = (x, v, classe, quand) => `<rect class="${classe}" x="${x}" y="${100 - v / max * 96}" width="${large}" height="${v / max * 96}"><title>${quand} : ${argent(v)}</title></rect>`;
  zone.innerHTML = `<div class="barre"><button data-n="-1" aria-label="Précédent">‹</button><button data-n="1" aria-label="Suivant">›</button><button class="discret" data-vue>${annuel ? 'Voir par mois' : 'Voir par année'}</button><button data-a>+ Ajouter</button></div>
    <h2>${annuel ? 'Année ' + an : nom(mois, { month:'long', year:'numeric' })}</h2>
    <dl class="tuiles"><div><dt>Entrées</dt><dd>${argent(entrees)}</dd></div><div><dt>Dépenses</dt><dd>${argent(depenses)}</dd></div><div><dt>Solde</dt><dd>${argent(entrees - depenses)}</dd></div></dl>
    <figure class="graph mois"><figcaption>${annuel ? 'Par mois' : 'Par semaine'}<small><span class="vert">■</span> entrées <span class="rouge">■</span> dépenses</small></figcaption>
      <svg viewBox="0 0 312 100" role="img" aria-label="Entrées et dépenses">${serie.map(([, q, e, d], i) => barre(i * pas + pas / 2 - large, e, 'e', q) + barre(i * pas + pas / 2, d, 'd', q)).join('')}</svg>
      <div>${serie.map(x => `<span>${x[0]}</span>`).join('')}</div></figure>
    ${parCat.length ? '<h2>Dépenses par catégorie</h2>' + parCat.map(([c, v]) => `<div class="cat"><span>${net(c)}</span><span>${argent(v)}</span><progress max="${depenses}" value="${v}"></progress></div>`).join('') : ''}
    <h2>Opérations</h2>${l.map(t => `<div class="ligne ${t.sens}" data-id="${t.id}"><div><b>${argent((t.sens === 'entree' ? 1 : -1) * Math.round(t.montant * 100))}</b><small>${net(t.categorie || 'Sans catégorie')}${t.note ? ', ' + net(t.note) : ''} · ${dateLongue(t.le || t.date)}${t.recurrence ? ' 🔁' : ''}</small></div></div>`).join('') || '<p class="vide">Rien pour cette période.</p>'}
    <details class="fiche cats"><summary>Catégories</summary>${cats.map((c, i) => `<div class="duo" data-i="${i}"><span>${net(c)}</span><button class="discret" data-r>Renommer</button><button class="discret" data-s>Supprimer</button></div>`).join('')}<button class="discret" data-c>+ Catégorie</button></details>`;
  const agir = async requete => { const { error } = await requete; error ? alert(error.message) : charger(); };
  zone.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { mois = decaler(mois, b.dataset.n * (annuel ? 12 : 1)); dessiner(); });
  zone.querySelector('[data-vue]').onclick = () => { annuel = !annuel; dessiner(); };
  zone.querySelector('[data-a]').onclick = () => ouvrir();
  zone.querySelectorAll('.ligne').forEach(d => d.onclick = () => ouvrir(trans.find(t => t.id === d.dataset.id)));
  zone.querySelector('[data-c]').onclick = () => { const n = prompt('Nouvelle catégorie :')?.trim(); if (n) agir(db.from('categories').insert({ nom: n })); };
  zone.querySelectorAll('[data-i]').forEach(d => {
    const c = cats[d.dataset.i];
    d.querySelector('[data-r]').onclick = () => { const n = prompt('Nouveau nom :', c)?.trim(); if (n && n !== c) agir(db.from('categories').update({ nom: n }).eq('nom', c)); };
    d.querySelector('[data-s]').onclick = () => { if (confirm(`Supprimer « ${c} » ? Les opérations restent, sans catégorie.`)) agir(db.from('categories').delete().eq('nom', c)); };
  });
}

SECTIONS.push({ id:'budget', nom:'Budget', icone:'$', couleur:'bleu',
  afficher(z) { zone = document.createElement('div'); z.replaceChildren(zone); charger(); } });
})();
