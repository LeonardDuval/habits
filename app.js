const $ = id => document.getElementById(id);
let db;
try { db = supabase.createClient(CONFIG.url, CONFIG.cle); }
catch (e) { $('erreur').textContent = 'Vérifie config.js (et ta connexion Internet).'; }

$('menu').innerHTML = SECTIONS.map(s => `<a href="#${s.id}" style="--c:var(--${s.couleur})"><b aria-hidden="true">${s.icone}</b>${s.nom}</a>`).join('');

function afficher() {
  const s = SECTIONS.find(x => '#' + x.id === location.hash) || SECTIONS[0];
  $('titre').textContent = s.titre || s.nom;
  $('contenu').style.setProperty('--c', `var(--${s.couleur})`);
  s.afficher($('contenu'));
  document.querySelectorAll('#menu a').forEach(a =>
    a.hash === '#' + s.id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
function etat(session) {
  $('connexion').hidden = !!session;
  $('app').hidden = !session;
  if (session) afficher();
}
addEventListener('hashchange', afficher);

$('connexion').onsubmit = async e => {
  e.preventDefault();
  if (!db) return;
  $('erreur').textContent = '';
  const { error } = await db.auth.signInWithPassword({ email: $('courriel').value, password: $('mdp').value });
  if (error) $('erreur').textContent = 'Connexion refusée : ' + error.message;
};
$('sortir').onclick = () => db.auth.signOut();

etat(null);
if (db) db.auth.onAuthStateChange((_, session) => etat(session));

// Outils partagés
const net = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const midi = s => new Date(s + 'T12:00');
const dateLongue = s => midi(s).toLocaleDateString('fr-CA', { weekday:'long', day:'numeric', month:'long' });
const dans = s => { const n = Math.round((midi(s) - midi(iso(new Date()))) / 864e5); return n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : n > 0 ? `Dans ${n} jours` : `En retard de ${-n} j`; };
const carte = (e, droite, avant = '') => `<div data-id="${e.id}" class="ligne ${e.type}${e.fait ? ' fait' : ''}">${avant}<div><b>${e.note ? '📝 ' : ''}${net(e.titre)}</b><small>${net(e.cours || '')} ${droite}</small>${e.note ? `<small>${net(e.note)}</small>` : ''}</div></div>`;
async function lire(zone) {
  const { data, error } = await db.from('elements').select('*').order('date').order('debut');
  if (error) zone.innerHTML = `<p class="vide">Erreur : ${net(error.message)}</p>`;
  data?.forEach(e => { const c = data.find(x => x.id === e.cours_id); if (c) Object.assign(e, { debut: c.debut, fin: c.fin, cours: c.titre }); });
  return data;
}
