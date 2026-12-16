/* Accès par code aux prototypes de formation : déchiffre static/acces/formation.json (voir scripts/chiffrer_formation.py).
   Le code saisi est gardé dans le navigateur du visiteur : il ne le tape qu'une fois pour toutes les pages. */
(() => {
  const form = document.getElementById('acces-form'); if (!form) return;
  const { base, page, fichier } = form.dataset, champ = form.querySelector('input'), err = form.querySelector('.err'), btn = form.querySelector('button');
  const CLE = 'micado-acces-formation', b64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  const dire = t => { err.textContent = t; err.hidden = false; };
  const memo = { lire() { try { return localStorage.getItem(CLE); } catch (e) { return null; } }, ecrire(v) { try { v ? localStorage.setItem(CLE, v) : localStorage.removeItem(CLE); } catch (e) { /* stockage refusé : le code sera redemandé */ } } };

  async function ouvrir(code) { // rend { contenu }, { fini: date } pour un code provisoire échu, ou null si le code est mauvais
    const r = await fetch(fichier); if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    const k0 = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
    const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(d.salt), iterations: d.it, hash: 'SHA-256' }, k0, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    for (const a of d.acces) { // chaque code ouvre sa propre copie de la clé du contenu
      let cle; try { cle = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(a.iv), additionalData: new TextEncoder().encode(a.fin) }, k, b64(a.cle)); } catch (e) { continue; }
      if (a.fin && Date.now() > new Date(a.fin + 'T23:59:59').getTime()) return { fini: new Date(a.fin + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) };
      const kc = await crypto.subtle.importKey('raw', cle, 'AES-GCM', false, ['decrypt']);
      return { contenu: JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(d.iv) }, kc, b64(d.ct)))) };
    }
    return null;
  }
  async function afficher(contenu) {
    if (!page) { document.getElementById('acces-ok').hidden = false; form.hidden = true; return; }
    const p = contenu.pages[page], main = document.querySelector('main'), url = t => t.split('{{BASE}}').join(base);
    main.innerHTML = url(p.html);
    main.querySelectorAll('a[href*="/docs/"]').forEach(a => { // fichiers à télécharger, eux aussi chiffrés
      const nom = a.getAttribute('href').split('?')[0].split('/').pop(); if (!contenu.fichiers[nom]) return;
      a.href = URL.createObjectURL(new Blob([b64(contenu.fichiers[nom])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = nom;
    });
    for (const s of p.scripts) await new Promise((ok, ko) => { const e = document.createElement('script'); if (s.code) { e.textContent = s.code; document.body.append(e); ok(); } else { e.src = url(s.src); e.onload = ok; e.onerror = ko; document.body.append(e); } });
    if (location.hash) { const c = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (c) c.scrollIntoView(); } else window.scrollTo(0, 0);
  }
  async function essayer(code, auto) {
    if (!(window.crypto && crypto.subtle)) { dire('Votre navigateur ne permet pas d’ouvrir ces pages. Essayez avec un navigateur récent.'); return; }
    btn.disabled = true; btn.textContent = 'Ouverture…'; err.hidden = true;
    try {
      const r = await ouvrir(code);
      if (r && r.contenu) { memo.ecrire(code); await afficher(r.contenu); }
      else if (r) { memo.ecrire(null); dire('Ce code provisoire n’est plus valable : il a pris fin le ' + r.fini + '.'); }
      else { memo.ecrire(null); dire(auto ? 'Le code enregistré n’est plus valable : demandez le nouveau à MICADO, puis saisissez-le.' : 'Code inconnu ou qui n’est plus valable. Vérifiez-le, ou demandez-en un nouveau à MICADO.'); }
    } catch (e) { console.error(e); dire('La page n’a pas pu être chargée. Vérifiez votre connexion, puis réessayez.'); }
    btn.disabled = false; btn.textContent = 'Ouvrir';
  }
  form.addEventListener('submit', ev => { ev.preventDefault(); const c = champ.value.trim().toUpperCase().replace(/\s+/g, ''); if (c) essayer(c); else dire('Saisissez votre code d’accès.'); });
  const deja = memo.lire(); if (deja) essayer(deja, true);
})();
