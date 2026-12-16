/* Accès par code aux prototypes de formation : déchiffre static/acces/formation.json (voir scripts/chiffrer_formation.py).
   Le code saisi est gardé dans le navigateur du visiteur : il ne le tape qu'une fois pour toutes les pages. */
(() => {
  const form = document.getElementById('acces-form'), fiches = document.getElementById('acces-fiches'); if (!form && !fiches) return;
  const { base, page, fichier } = (form || fiches).dataset, $ = s => form && form.querySelector(s), champ = $('input'), err = $('.err'), btn = $('button');
  const CLE = 'micado-acces-formation', b64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const dire = t => { err.textContent = t; err.hidden = false; };
  const memo = { lire() { try { return localStorage.getItem(CLE); } catch (e) { return null; } }, ecrire(v) { try { v ? localStorage.setItem(CLE, v) : localStorage.removeItem(CLE); } catch (e) { /* stockage refusé : le code sera redemandé */ } } };

  const telechargements = (zone, contenu) => zone.querySelectorAll('a[href*="/docs/"]').forEach(a => { // fichiers à télécharger, eux aussi chiffrés
    const nom = a.getAttribute('href').split('?')[0].split('/').pop(); if (!contenu.fichiers[nom]) return;
    a.href = URL.createObjectURL(new Blob([b64(contenu.fichiers[nom])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nom;
  });

  async function ouvrir(code) { // rend le contenu déchiffré, ou null si le code est mauvais
    const r = await fetch(fichier); if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    const k0 = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(d.salt), iterations: d.it, hash: 'SHA-256' }, k0, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    let clair; try { clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(d.iv) }, k, b64(d.ct)); } catch (e) { return null; }
    return JSON.parse(new TextDecoder().decode(clair));
  }
  async function afficher(contenu) {
    const url = t => t.split('{{BASE}}').join(base);
    if (!page) { // liste des prototypes réservés : page du code ou page Prototypes
      fiches.innerHTML = url(contenu.fiches); telechargements(fiches, contenu);
      if (form) { document.getElementById('acces-ok').hidden = false; form.hidden = true; return; }
      document.getElementById('acces-note').hidden = true;
      const a = document.createElement('a'), n = document.createElement('b'); a.href = '#formation'; n.textContent = fiches.querySelectorAll('.tile').length;
      a.append(fiches.querySelector('h2').textContent + ' ', n); document.querySelector('.rubriques a').after(a);
      return;
    }
    const p = contenu.pages[page], main = document.querySelector('main');
    main.innerHTML = url(p.html); document.title = main.querySelector('h1').textContent + ' · AF MICADO'; telechargements(main, contenu);
    for (const s of p.scripts) await new Promise((ok, ko) => { const e = document.createElement('script'); if (s.code) { e.textContent = s.code; document.body.append(e); ok(); } else { e.src = url(s.src); e.onload = ok; e.onerror = ko; document.body.append(e); } });
    if (location.hash) { const c = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (c) c.scrollIntoView(); } else window.scrollTo(0, 0);
  }
  async function essayer(code, auto) {
    if (!(window.crypto && crypto.subtle)) { dire('Votre navigateur ne permet pas d’ouvrir ces pages. Essayez avec un navigateur récent.'); return; }
    btn.disabled = true; btn.textContent = 'Ouverture…'; err.hidden = true;
    try {
      const contenu = await ouvrir(code);
      if (contenu) { memo.ecrire(code); await afficher(contenu); }
      else { memo.ecrire(null); dire(auto ? 'Le code enregistré n’est plus valable : il est renouvelé chaque année. Saisissez le nouveau code.' : 'Code inconnu. Vérifiez-le : il est renouvelé chaque année.'); }
    } catch (e) { console.error(e); dire('La page n’a pas pu être chargée. Vérifiez votre connexion, puis réessayez.'); }
    btn.disabled = false; btn.textContent = 'Ouvrir';
  }
  if (form) form.addEventListener('submit', ev => { ev.preventDefault(); const c = champ.value.trim().toUpperCase().replace(/\s+/g, ''); if (c) essayer(c); else dire('Saisissez votre code d’accès.'); });
  const deja = memo.lire(); if (deja && form) essayer(deja, true);
  else if (deja && window.crypto && crypto.subtle) ouvrir(deja).then(c => c ? afficher(c) : memo.ecrire(null)).catch(e => console.error(e));
})();
