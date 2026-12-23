(() => {
const TYPES = { cours:['Cours','bleu'], rdv:['Rendez-vous','mauve'], quart:['Quart de travail','kaki'],
  rappel:['Rappel','doux'], examen:['Examen','bourgogne'], remise:['Remise','orange'], outlook:['Outlook','sarcelle'] };
const H = 48; // pixels par heure
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const jour = s => new Date(s + 'T12:00');
const plus = (s, n) => { const d = jour(s); d.setDate(d.getDate() + n); return iso(d); };
const min = t => +t.slice(0,2) * 60 + +t.slice(3,5);
const heure = m => `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
const net = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const a_lieu = (e, j) => e.date === j || (e.jusqu && j > e.date && j <= e.jusqu && jour(j).getDay() === jour(e.date).getDay());

let vue = innerWidth < 800 ? 1 : 7, ref = iso(new Date()), liste = [], zone, defile = 7 * H;

const dlg = document.createElement('dialog');
dlg.innerHTML = `<form method="dialog">
 <label>Titre<input name="titre" required></label>
 <label>Type<select name="type">${Object.entries(TYPES).map(([k,v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
 <label>Cours (facultatif)<input name="cours"></label>
 <label>Date<input name="date" type="date" required></label>
 <label>Pendant le cours<select name="cours_id"></select></label>
 <div class="duo heures-saisie"><label>Début<input name="debut" type="time" required></label><label>Fin<input name="fin" type="time" required></label></div>
 <label>Répéter chaque semaine jusqu’au<input name="jusqu" type="date"></label>
 <label>Commentaire<textarea name="note" rows="3"></textarea></label>
 <fieldset><legend>Rappels</legend><div class="rappels"></div>
  <div class="duo"><input name="xn" type="number" min="1" placeholder="Autre : x" aria-label="Nombre"><select name="xu" aria-label="Unité"><option value="1">minutes avant</option><option value="60">heures avant</option><option value="1440">jours avant</option></select></div></fieldset>
 <p class="err" role="alert"></p>
 <div class="duo"><button value="ok">Enregistrer</button><button value="suppr" class="discret" formnovalidate>Supprimer</button><button value="non" class="discret" formnovalidate>Annuler</button></div>
</form>`;
document.body.append(dlg);
const f = dlg.querySelector('form');
let courant, apres;
const echeance = t => t === 'examen' || t === 'remise';
const lie = e => echeance(e.type) && liste.find(c => c.id === e.cours_id && a_lieu(c, e.date));

function champs(choix = f.elements.cours_id.value) {
  const ex = echeance(f.elements.type.value), date = f.elements.date.value, s = f.elements.cours_id;
  s.innerHTML = '<option value="">Aucun (soir, fin de semaine…)</option>' + liste.filter(c => ['cours','outlook'].includes(c.type) && date && a_lieu(c, date))
    .map(c => `<option value="${c.id}">${net(c.titre)} (${c.debut.slice(0,5)})</option>`).join('');
  s.value = choix; if (s.selectedIndex < 0) s.value = '';
  const lien = ex && s.value !== '';
  s.parentElement.hidden = !ex;
  for (const el of [f.querySelector('.heures-saisie'), f.elements.cours.parentElement, f.elements.jusqu.parentElement]) el.hidden = lien;
}
f.elements.type.onchange = f.elements.date.onchange = f.elements.cours_id.onchange = () => champs();


function ouvrir(e, rappel = charger, seulement) {
  courant = e; apres = rappel;
  f.elements.type.innerHTML = Object.entries(TYPES).filter(([k]) => seulement ? seulement.includes(k) : k !== 'outlook' || e.type === k).map(([k,v]) => `<option value="${k}">${v[0]}</option>`).join('');
  for (const c of ['titre','type','cours','date','debut','fin','jusqu','note']) f.elements[c].value = e[c] || (c === 'type' ? 'cours' : '');
  champs(e.cours_id || '');
  const ro = e.type === 'outlook';
  for (const c of ['titre','type','cours','date','debut','fin','jusqu','cours_id']) f.elements[c].disabled = ro;
  f.elements.xn.value = '';
  const dit = m => m === 0 ? 'À l’heure' : m % 1440 === 0 ? `${m/1440} j` : m % 60 === 0 ? `${m/60} h` : `${m} min`;
  f.querySelector('.rappels').innerHTML = [...new Set([0, 10, 30, 60, 1440, ...(e.rappels || [])])].sort((a, b) => a - b)
    .map(m => `<label><input type="checkbox" name="r" value="${m}" ${e.rappels?.includes(m) ? 'checked' : ''}> ${dit(m)}</label>`).join('');
  f.querySelector('[value=suppr]').hidden = !e.id || ro;
  f.querySelector('.err').textContent = '';
  dlg.showModal();
}
f.onsubmit = async ev => {
  const action = ev.submitter.value;
  if (action === 'non') return;
  ev.preventDefault();
  const err = f.querySelector('.err');
  if (action === 'suppr') {
    if (ev.submitter.dataset.sur !== courant.id) { ev.submitter.dataset.sur = courant.id; err.textContent = 'Touche encore « Supprimer » pour confirmer (toute la série si répété).'; return; }
    return finir(await db.from('elements').delete().eq('id', courant.id));
  }
  const donnees = new FormData(f), v = Object.fromEntries(donnees);
  v.rappels = donnees.getAll('r').map(Number);
  if (v.xn > 0) v.rappels.push(Math.round(v.xn * v.xu));
  v.rappels = [...new Set(v.rappels)]; delete v.r; delete v.xn; delete v.xu;
  v.cours = v.cours || null; v.note = v.note.trim() || null; v.jusqu = v.jusqu || null;
  if (courant.type === 'outlook') { // lecture seule : note et rappels (toute la série)
    const r = await db.from('elements').update({ rappels: v.rappels }).like('ics_uid', courant.ics_uid.split('|')[0] + '|%');
    if (r.error) return finir(r);
    return finir(await db.from('elements').update({ note: v.note.trim() || null }).eq('id', courant.id));
  }
  v.cours_id = echeance(v.type) && v.cours_id || null;
  const c = liste.find(x => x.id === v.cours_id);
  if (c) Object.assign(v, { debut: c.debut, fin: c.fin, cours: c.titre, jusqu: null });
  if (v.fin <= v.debut) { err.textContent = 'La fin doit être après le début.'; return; }
  finir(await (courant.id ? db.from('elements').update(v).eq('id', courant.id) : db.from('elements').insert(v)));
};
function finir({ error }) {
  if (error) { f.querySelector('.err').textContent = error.message; return; }
  dlg.close(); apres();
}

async function charger() {
  const { data, error } = await db.from('elements').select('*');
  if (error) { zone.innerHTML = `<p class="vide">Erreur : ${net(error.message)} (as-tu exécuté le fichier SQL ?)</p>`; return; }
  liste = data; dessiner();
}

function dessiner() {
  const depart = vue === 7 ? plus(ref, -((jour(ref).getDay() + 6) % 7)) : ref; // lundi
  const jours = [...Array(vue)].map((_, i) => plus(depart, i));
  const maint = new Date(), auj = iso(maint), top = (maint.getHours() * 60 + maint.getMinutes()) / 60 * H;
  const nom = j => jour(j).toLocaleDateString('fr-CA', { weekday:'long', day:'numeric', month:'long' });
  zone.innerHTML = `<div class="barre">
    <button data-n="-1" aria-label="Précédent">‹</button><button data-n="0">Auj.</button><button data-n="1" aria-label="Suivant">›</button>
    <button data-v="${vue === 7 ? 1 : 7}">${vue === 7 ? 'Jour' : 'Semaine'}</button><button data-ajout>+ Ajouter</button></div>
   <div class="tetes">${jours.map(j => `<span class="${j === auj ? 'auj' : ''}">${nom(j)}</span>`).join('')}</div>
   <div class="grille"><div class="heures">${[...Array(24)].map((_, h) => `<span>${h} h</span>`).join('')}</div>
   ${jours.map(j => `<div class="col${j === auj ? ' auj' : ''}" data-j="${j}">${blocs(j)}${j === auj ? `<div class="maintenant" style="top:${top}px"></div>` : ''}</div>`).join('')}</div>`;
  const g = zone.querySelector('.grille');
  g.scrollTop = defile; g.onscroll = () => defile = g.scrollTop;
  zone.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { ref = +b.dataset.n ? plus(ref, b.dataset.n * vue) : iso(new Date()); dessiner(); });
  zone.querySelector('[data-v]').onclick = ev => { vue = +ev.target.dataset.v; dessiner(); };
  zone.querySelector('[data-ajout]').onclick = () => ouvrir({ date: ref, debut:'09:00', fin:'10:00' });
  zone.querySelectorAll('.col').forEach(c => c.onclick = ev => {
    if (ev.target !== c) return;
    const m = Math.min(Math.floor(ev.offsetY / H * 2) * 30, 1380);
    ouvrir({ date: c.dataset.j, debut: heure(m), fin: heure(m + 59) });
  });
  zone.querySelectorAll('.bloc').forEach(glisser);
}

function blocs(j) {
  const fins = []; // une voie par chevauchement
  const l = liste.filter(e => a_lieu(e, j) && !lie(e)).sort((a, b) => min(a.debut) - min(b.debut))
    .map(e => { let v = fins.findIndex(x => x <= min(e.debut)); if (v < 0) v = fins.length; fins[v] = min(e.fin); return [e, v]; });
  const marque = x => `<span class="marque ${x.type}" data-ex="${x.id}">${x.type === 'examen' ? 'EXAMEN' : 'REMISE'} : ${net(x.titre)}${x.note ? ' 📝' : ''}</span>`;
  const d = new Date(), auj = iso(d), m = d.getHours() * 60 + d.getMinutes();
  return l.map(([e, v]) => `<div class="bloc ${e.type}${j < auj || (j === auj && min(e.fin) <= m) ? ' passe' : ''}" data-id="${e.id}" style="--c:var(--${TYPES[e.type][1]});top:${min(e.debut)/60*H}px;height:${Math.max((min(e.fin)-min(e.debut))/60*H, 20)}px;left:${v/fins.length*100}%;width:${100/fins.length}%">
    <b>${e.note ? '<span aria-label="Contient une note">📝</span> ' : ''}${net(e.titre)}</b>${echeance(e.type) ? `<span class="marque ${e.type}">${e.type === 'examen' ? 'EXAMEN' : 'REMISE'}</span>` : ''}${liste.filter(x => x.date === j && x.cours_id === e.id && echeance(x.type)).map(marque).join('')}<small>${e.debut.slice(0,5)}–${e.fin.slice(0,5)}</small><i></i></div>`).join('');
}

function glisser(el) {
  const o = liste.find(x => x.id === el.dataset.id);
  if (o.type === 'outlook') { el.style.touchAction = 'auto'; el.onclick = ev => ouvrir(liste.find(x => x.id === ev.target.dataset.ex) || o); return; }
  el.onpointerdown = d => {
    const e = liste.find(x => x.id === el.dataset.id), etire = d.target.tagName === 'I';
    const col = el.parentElement, j0 = col.dataset.j, duree = min(e.fin) - min(e.debut);
    let debut = min(e.debut), fin = min(e.fin), j = j0, bouge = false;
    el.setPointerCapture(d.pointerId);
    el.onpointermove = m => {
      if (Math.hypot(m.clientX - d.clientX, m.clientY - d.clientY) < 6 && !bouge) return;
      bouge = true;
      const delta = Math.round((m.clientY - d.clientY) / H * 4) * 15;
      if (etire) fin = Math.min(Math.max(min(e.fin) + delta, debut + 15), 1439);
      else {
        debut = Math.min(Math.max(min(e.debut) + delta, 0), 1439 - duree); fin = debut + duree;
        const c = document.elementsFromPoint(m.clientX, m.clientY).find(x => x.classList.contains('col'));
        if (c) { j = c.dataset.j; if (c !== el.parentElement) { c.append(el); el.setPointerCapture(d.pointerId); } }
      }
      el.style.top = debut / 60 * H + 'px'; el.style.height = (fin - debut) / 60 * H + 'px';
    };
    el.onpointercancel = () => dessiner();
    el.onpointerup = async () => {
      el.onpointermove = el.onpointerup = null;
      if (!bouge) return ouvrir(liste.find(x => x.id === d.target.dataset.ex) || e);
      const ecart = Math.round((jour(j) - jour(j0)) / 864e5);
      const { error } = await db.from('elements').update({ debut: heure(debut), fin: heure(fin), date: plus(e.date, ecart) }).eq('id', e.id);
      if (error) alert('Non enregistré : ' + error.message);
      charger();
    };
  };
}

window.editer = (e, donnees, rappel) => { liste = donnees; ouvrir(e, rappel, ['examen','remise']); };

SECTIONS.push({ id:'calendrier', nom:'Calendrier', icone:'▦', couleur:'mauve',
  afficher(z) { zone = document.createElement('div'); z.replaceChildren(zone); charger(); } });
})();
