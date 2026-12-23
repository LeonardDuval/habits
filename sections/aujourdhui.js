SECTIONS.push({ id:'aujourdhui', nom:'Accueil', titre:'Aujourd’hui', icone:'◉', couleur:'bleu',
  async afficher(parent) {
    const zone = document.createElement('div'); parent.replaceChildren(zone);
    const tout = await lire(zone); if (!tout) return;
    const j = iso(new Date());
    const jour = tout.filter(e => e.date === j || (e.jusqu && j > e.date && j <= e.jusqu && midi(j).getDay() === midi(e.date).getDay()))
      .sort((a, b) => a.debut.localeCompare(b.debut));
    const suite = tout.filter(e => ['examen','remise'].includes(e.type) && !e.fait && e.date >= j).slice(0, 5);
    zone.innerHTML = `<p>${dateLongue(j)}</p>
      <h2>Ta journée</h2><div id="journee"></div>
      <h2>Prochaines échéances</h2>${suite.map(e => carte(e, `${dans(e.date)}, ${dateLongue(e.date)}`)).join('') || '<p class="vide">Aucune échéance.</p>'}
      <button class="discret" id="export">Exporter mes données</button> <button class="discret" id="notif">Activer les notifications</button> <button class="discret" id="lier">Lier Outlook</button> <button class="discret" id="sync">Synchroniser Outlook</button>
      <p style="text-align:right;margin-top:2rem;font-size:.8rem;color:var(--doux);opacity:.75">Version 8.0</p>`;
    const enMin = t => +t.slice(0,2) * 60 + +t.slice(3,5);
    const peindre = () => {
      const d = new Date(), m = d.getHours() * 60 + d.getMinutes();
      zone.querySelector('#journee').innerHTML = jour.map(e => {
        const debut = enMin(e.debut), fin = enMin(e.fin), reste = fin - m;
        let classe = '', texte = `${e.debut.slice(0,5)}–${e.fin.slice(0,5)}`;
        if (reste <= 0) { classe = 'passe '; texte += ' · Terminé'; }
        else if (m >= debut) {
          classe = 'encours ';
          texte += ` · En cours, encore ${reste >= 60 ? Math.floor(reste / 60) + ' h ' : ''}${reste % 60} min<progress max="${fin - debut}" value="${m - debut}"></progress>`;
        }
        return carte(e, texte).replace('class="ligne ', `class="ligne ${classe}`);
      }).join('') || '<p class="vide">Rien de prévu.</p>';
    };
    peindre();
    const minuterie = setInterval(() => {
      if (!zone.isConnected) return clearInterval(minuterie);
      if (iso(new Date()) !== j) return this.afficher(parent);
      peindre();
    }, 30000);
    const synchro = async () => {
      const { data, error } = await db.functions.invoke('outlook');
      if (error) return alert('Synchro impossible. Vérifie la fonction « outlook » (Logs).');
      alert(data.liens ? `${data.total} événements Outlook synchronisés.` : 'Lie d’abord ton calendrier Outlook.');
      this.afficher(parent);
    };
    zone.querySelector('#sync').onclick = synchro;
    zone.querySelector('#lier').onclick = async () => {
      const lien = prompt('Colle ton lien ICS Outlook :')?.trim();
      if (!lien) return;
      const { error } = await db.from('reglages').upsert({ ics_url: lien });
      error ? alert(error.message) : synchro();
    };
    zone.querySelector('#notif').onclick = async ev => {
      try {
        if (!('PushManager' in window)) throw new Error('Sur iPhone, ouvre Habits avec l’icône de l’écran d’accueil.');
        if (await Notification.requestPermission() !== 'granted') throw new Error('Notifications refusées dans les réglages.');
        await navigator.serviceWorker.register('sw.js');
        const reg = await navigator.serviceWorker.ready;
        const cle = Uint8Array.from(atob(CONFIG.vapid.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
        const a = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle })).toJSON();
        const { error } = await db.from('abonnements').upsert({ endpoint: a.endpoint, p256dh: a.keys.p256dh, auth: a.keys.auth });
        if (error) throw error;
        ev.target.textContent = 'Notifications activées ✓';
      } catch (err) { alert(err.message); }
    };
    zone.querySelector('#export').onclick = async () => {
      const [s, x, c, t, fi] = await Promise.all(['seances','exercices','categories','transactions','fichiers'].map(n => db.from(n).select('*')));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify({ elements: tout, seances: s.data, exercices: x.data, categories: c.data, transactions: t.data, fichiers: fi.data }, null, 2)], { type:'application/json' }));
      a.download = `habits-${j}.json`; a.click();
    };
  }
});
