SECTIONS.push({ id:'aujourdhui', nom:'Accueil', titre:'Aujourd’hui', icone:'◉', couleur:'bleu',
  async afficher(parent) {
    const zone = document.createElement('div'); parent.replaceChildren(zone);
    const tout = await lire(zone); if (!tout) return;
    const j = iso(new Date());
    const jour = tout.filter(e => e.date === j || (e.jusqu && j > e.date && j <= e.jusqu && midi(j).getDay() === midi(e.date).getDay()))
      .sort((a, b) => a.debut.localeCompare(b.debut));
    const suite = tout.filter(e => ['examen','remise'].includes(e.type) && !e.fait && e.date >= j).slice(0, 5);
    zone.innerHTML = `<p>${dateLongue(j)}</p>
      <h2>Ta journée</h2>${jour.map(e => carte(e, `${e.debut.slice(0,5)}–${e.fin.slice(0,5)}`)).join('') || '<p class="vide">Rien de prévu.</p>'}
      <h2>Prochaines échéances</h2>${suite.map(e => carte(e, `${dans(e.date)}, ${dateLongue(e.date)}`)).join('') || '<p class="vide">Aucune échéance.</p>'}
      <button class="discret">Exporter mes données</button>
      <p style="text-align:right;margin-top:2rem;font-size:.8rem;color:var(--doux);opacity:.75">Version 2.5</p>`;
    zone.querySelector('button').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ elements: tout }, null, 2)], { type:'application/json' }));
      a.download = `habits-${j}.json`; a.click();
    };
  }
});
