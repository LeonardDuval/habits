SECTIONS.push({ id:'examens', nom:'Examens', titre:'Examens et remises', icone:'✓', couleur:'bourgogne',
  async afficher(parent) {
    const zone = document.createElement('div'); parent.replaceChildren(zone);
    const tout = await lire(zone); if (!tout) return;
    const l = tout.filter(e => ['examen','remise'].includes(e.type)).sort((a, b) => a.fait - b.fait);
    zone.innerHTML = `<button data-ajout>+ Ajouter</button>
      ${l.map(e => carte(e, `${e.fait ? '' : dans(e.date) + ', '}${dateLongue(e.date)}`, `<input type="checkbox" data-id="${e.id}" aria-label="Fait" ${e.fait ? 'checked' : ''}>`)).join('') || '<p class="vide">Ajoute ton premier examen.</p>'}`;
    const apres = ({ error }) => error ? alert(error.message) : this.afficher(parent);
    const revoir = () => this.afficher(parent);
    zone.querySelector('[data-ajout]').onclick = () => editer({ type:'examen', date: iso(new Date()), debut:'09:00', fin:'10:00' }, tout, revoir);
    zone.querySelectorAll('.ligne').forEach(d => d.onclick = ev => {
      if (ev.target.tagName !== 'INPUT') editer(tout.find(e => e.id === d.dataset.id), tout, revoir);
    });
    zone.querySelectorAll('[type=checkbox]').forEach(c => c.onchange = async () =>
      apres(await db.from('elements').update({ fait: c.checked }).eq('id', c.dataset.id)));
  }
});
