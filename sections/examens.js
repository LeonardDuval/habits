SECTIONS.push({ id:'examens', nom:'Examens', titre:'Examens et remises', icone:'✓', couleur:'bourgogne',
  async afficher(parent) {
    const zone = document.createElement('div'); parent.replaceChildren(zone);
    const tout = await lire(zone); if (!tout) return;
    const l = tout.filter(e => ['examen','remise'].includes(e.type)).sort((a, b) => a.fait - b.fait);
    zone.innerHTML = `<form class="ajout">
        <input name="titre" placeholder="Titre" required><select name="type"><option value="examen">Examen</option><option value="remise">Remise</option></select>
        <input name="cours" placeholder="Cours"><input name="date" type="date" required aria-label="Date"><input name="debut" type="time" value="09:00" required aria-label="Heure">
        <button>Ajouter</button></form>
      ${l.map(e => carte(e, `${e.fait ? '' : dans(e.date) + ', '}${dateLongue(e.date)}`, `<input type="checkbox" data-id="${e.id}" aria-label="Fait" ${e.fait ? 'checked' : ''}>`)).join('') || '<p class="vide">Ajoute ton premier examen.</p>'}`;
    const apres = ({ error }) => error ? alert(error.message) : this.afficher(parent);
    zone.querySelector('form').onsubmit = async ev => {
      ev.preventDefault();
      const v = Object.fromEntries(new FormData(ev.target));
      if (v.debut > '23:58') v.debut = '23:58';
      const m = Math.min(+v.debut.slice(0,2) * 60 + +v.debut.slice(3) + 60, 1439);
      v.fin = `${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
      v.cours = v.cours || null;
      apres(await db.from('elements').insert(v));
    };
    zone.querySelectorAll('[type=checkbox]').forEach(c => c.onchange = async () =>
      apres(await db.from('elements').update({ fait: c.checked }).eq('id', c.dataset.id)));
  }
});
