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
