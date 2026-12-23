(() => {
const taille = o => o < 1048576 ? `${Math.ceil(o / 1024)} Ko` : `${(o / 1048576).toLocaleString('fr-CA', { maximumFractionDigits: 1 })} Mo`;
let zone, choisi = '';

async function charger() {
  const [f, c] = await Promise.all([db.from('fichiers').select('*').order('nom'), db.from('elements').select('titre, cours, type')]);
  if (f.error || c.error) { zone.innerHTML = `<p class="vide">Erreur : ${net((f.error || c.error).message)} (fichier 011 exécuté ?)</p>`; return; }
  const cours = [...new Set([...f.data.map(x => x.cours), ...c.data.map(x => x.type === 'cours' ? x.titre : x.cours)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  // liens privés, valides 1 heure
  const liens = f.data.length ? (await db.storage.from('fichiers').createSignedUrls(f.data.map(x => x.chemin), 3600)).data || [] : [];
  const lien = x => {
    const u = liens.find(l => l.path === x.chemin)?.signedUrl;
    return u && (/\.pdf$/i.test(x.nom) ? u : `${u}&download=${encodeURIComponent(x.nom)}`);
  };
  const total = f.data.reduce((t, x) => t + x.taille, 0);
  zone.innerHTML = `<div class="ajout"><select aria-label="Cours">${cours.map(n => `<option>${net(n)}</option>`).join('')}<option value="">Autre cours…</option></select>
      <button>+ Ajouter des fichiers</button><input type="file" accept=".pdf,.doc,.docx,.xls,.xlsx" multiple hidden></div>
    <p>${taille(total)} utilisés sur 1 Go</p><progress class="espace" max="1073741824" value="${total}"></progress>
    ${cours.filter(n => f.data.some(x => x.cours === n)).map(n => `<h2>${net(n)}</h2>` + f.data.filter(x => x.cours === n).map(x =>
      `<div class="ligne fichier"><div><a href="${net(lien(x) || '#')}" target="_blank" rel="noopener">${net(x.nom)}</a><small>${taille(x.taille)}</small></div><button class="discret" data-c="${net(x.chemin)}">Supprimer</button></div>`).join('')).join('') || '<p class="vide">Aucun fichier.</p>'}`;
  const liste = zone.querySelector('select'), champ = zone.querySelector('[type=file]');
  if (cours.includes(choisi)) liste.value = choisi;
  let vers;
  zone.querySelector('.ajout button').onclick = () => {
    vers = liste.value || prompt('Nom du cours :')?.trim();
    if (vers) champ.click();
  };
  champ.onchange = async () => {
    const bouton = zone.querySelector('.ajout button');
    bouton.disabled = true; bouton.textContent = 'Envoi…'; choisi = vers;
    const { data } = await db.auth.getUser();
    for (const x of champ.files) {
      const chemin = `${data.user.id}/${crypto.randomUUID()}.${x.name.split('.').pop().toLowerCase()}`;
      let { error } = await db.storage.from('fichiers').upload(chemin, x);
      if (!error) {
        ({ error } = await db.from('fichiers').insert({ chemin, nom: x.name, cours: vers, taille: x.size }));
        if (error) await db.storage.from('fichiers').remove([chemin]);
      }
      if (error) alert(`${x.name} : ${error.message}`);
    }
    charger();
  };
  zone.querySelectorAll('[data-c]').forEach(b => b.onclick = async () => {
    if (!confirm('Supprimer ce fichier pour de bon ?')) return;
    let { error } = await db.storage.from('fichiers').remove([b.dataset.c]);
    if (!error) ({ error } = await db.from('fichiers').delete().eq('chemin', b.dataset.c));
    error ? alert(error.message) : charger();
  });
}

SECTIONS.push({ id:'fichiers', nom:'Fichiers', icone:'▤', couleur:'mauve',
  afficher(z) { zone = document.createElement('div'); z.replaceChildren(zone); charger(); } });
})();
