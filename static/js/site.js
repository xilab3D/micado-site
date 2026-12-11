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
  $$('form.cform').forEach(form => {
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
})();
