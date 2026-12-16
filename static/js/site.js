(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* Menu mobile */
  const menuBtn = $('#menu-btn'), nav = $('#nav');
  if (menuBtn && nav) menuBtn.addEventListener('click', () => { const o = nav.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', o); });

  /* Carrousel des prototypes (accueil) : flèches précédent / suivant */
  $$('.carousel').forEach(car => {
    const track = $('.car-track', car), prev = $('.prev', car), next = $('.next', car);
    const maj = () => { prev.disabled = track.scrollLeft < 8; next.disabled = track.scrollLeft > track.scrollWidth - track.clientWidth - 8; };
    const pas = () => Math.max(296, track.clientWidth - 296);
    prev.addEventListener('click', () => track.scrollBy({ left: -pas(), behavior: 'smooth' }));
    next.addEventListener('click', () => track.scrollBy({ left: pas(), behavior: 'smooth' }));
    track.addEventListener('scroll', maj, { passive: true });
    window.addEventListener('resize', maj);
    maj();
  });

  /* Formulaire de contact : Web3Forms si une clé est fournie (hugo.toml), sinon messagerie du visiteur */
  $$('form.cform:not(.fx):not(#acces-form)').forEach(form => {
    const err = $('.err', form), ok = $('.ok', form), btn = $('button[type=submit]', form);
    const val = n => (form.elements[n] ? form.elements[n].value.trim() : '');
    form.addEventListener('submit', async e => {
      e.preventDefault(); err.hidden = true; ok.hidden = true;
      if (form.elements.botcheck.checked) return;
      const email = val('email'), nom = (val('prenom') + ' ' + val('nom')).trim(), msg = val('message');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = 'Merci d’indiquer une adresse e-mail valide.'; err.hidden = false; return; }
      const objet = 'Contact site MICADO' + (nom ? ' : ' + nom : '');
      const corps = msg + '\n\n' + nom + '\n' + email;
      const key = form.dataset.key;
      if (!key) { location.href = 'mailto:' + form.dataset.to + '?subject=' + encodeURIComponent(objet) + '&body=' + encodeURIComponent(corps); return; }
      btn.disabled = true;
      try {
        const r = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ access_key: key, subject: objet, from_name: nom || email, email, message: corps }) });
        if (!r.ok) throw new Error(r.status);
        form.reset(); ok.textContent = 'Merci, votre message est bien envoyé.'; ok.hidden = false;
      } catch (x) {
        err.textContent = "L'envoi n'a pas abouti. Écrivez-nous directement à " + form.dataset.to + '.'; err.hidden = false;
      } finally { btn.disabled = false; }
    });
  });

  /* Formulaires du site (data/formulaires.json, partial formulaire.html) : questions qui n'apparaissent que selon
     une réponse précédente, contrôle des réponses obligatoires, envoi par Web3Forms ou, sans clé, par la messagerie. */
  $$('form.fx').forEach(form => {
    const err = $('.err', form), ok = $('.ok', form), btn = $('button[type=submit]', form), champs = $$('.fx-champ', form);
    const parNom = nom => champs.find(c => c.dataset.nom === nom);
    const entrees = c => $$('[name="' + c.dataset.nom + '"]', c);
    const coches = c => entrees(c).filter(i => (i.type === 'radio' || i.type === 'checkbox') ? i.checked : i.value.trim()).map(i => i.value.trim());
    const autre = c => $('.fx-autre', c);
    const visible = c => { if (!c.dataset.si) return true; const p = parNom(c.dataset.si); return !!p && visible(p) && coches(p).some(v => c.dataset.siValeurs.split('|').includes(v)); };
    const reponse = c => coches(c).map(v => (v === 'Autre' && autre(c)) ? 'Autre : ' + (autre(c).value.trim() || 'non précisé') : v);
    const maj = () => champs.forEach(c => {
      const v = visible(c); c.hidden = !v; $$('input,select,textarea', c).forEach(i => { i.disabled = !v; });
      const a = autre(c); if (a) { const on = v && entrees(c).some(i => i.hasAttribute('data-autre') && i.checked); a.hidden = !on; a.disabled = !on; }
    });
    // une réponse peut être choisie par l'adresse de la page, par exemple ?demande=certification
    new URLSearchParams(location.search).forEach((val, cle) => { const c = parNom(cle); if (c) entrees(c).forEach(i => { if (i.dataset.id === val || i.value === val) i.checked = true; }); });
    form.addEventListener('change', () => { maj(); champs.forEach(c => c.classList.remove('fx-erreur')); });
    maj();

    form.addEventListener('submit', async e => {
      e.preventDefault(); err.hidden = true; ok.hidden = true;
      if (form.elements.botcheck.checked) return;
      maj();
      const vus = champs.filter(c => !c.hidden);
      const manque = vus.find(c => {
        const r = coches(c), mail = entrees(c).some(i => i.type === 'email');
        if (c.hasAttribute('data-requis') && !r.length) return true;
        if (mail && r.length && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r[0])) return true;
        return r.includes('Autre') && autre(c) && !autre(c).value.trim();
      });
      if (manque) {
        manque.classList.add('fx-erreur'); err.textContent = 'Merci de compléter : ' + manque.dataset.label + '.'; err.hidden = false;
        manque.scrollIntoView({ block: 'center', behavior: 'smooth' });
        const i = $('input,select,textarea', manque); if (i) i.focus({ preventScroll: true });
        return;
      }
      const lignes = vus.map(c => [c.dataset.label, reponse(c).join(', ')]).filter(l => l[1]);
      const champMail = vus.find(c => entrees(c).some(i => i.type === 'email')), email = champMail ? coches(champMail)[0] : '';
      const nom = ['prenom', 'nom'].map(n => parNom(n) ? coches(parNom(n))[0] || '' : '').join(' ').trim();
      const objet = form.dataset.objet + ' : ' + (nom || email);
      const key = form.dataset.key;
      if (!key) {
        const corps = lignes.map(l => l[0] + ' :\n' + l[1]).join('\n\n');
        location.href = 'mailto:' + form.dataset.to + '?subject=' + encodeURIComponent(objet) + '&body=' + encodeURIComponent(corps); return;
      }
      const donnees = { access_key: key, subject: objet, from_name: 'Site MICADO', replyto: email, email: email, botcheck: false };
      lignes.forEach(l => { donnees[l[0]] = l[1]; });
      btn.disabled = true;
      try {
        const r = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(donnees) });
        if (!r.ok) throw new Error(r.status);
        form.reset(); maj(); ok.textContent = form.dataset.merci; ok.hidden = false;
      } catch (x) {
        err.textContent = "L'envoi n'a pas abouti. Écrivez-nous directement à " + form.dataset.to + '.'; err.hidden = false;
      } finally { btn.disabled = false; }
    });
  });
})();
