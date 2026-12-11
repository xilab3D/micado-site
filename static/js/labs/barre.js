/* Laboratoire : barreau à deux tronçons en traction, modélisé par deux éléments barre (3 nœuds, 1 ddl par nœud).
   Les cinq étapes de l'exercice : matrices élémentaires, assemblage, chargement, inconnues, résolution. */
(() => {
  const DEF = { F3: 1000, F2: 0, A1: 50, A2: 20, L1: 50, L2: 50, E: 210000, amp: 1000 };
  /* Résolution : u1 = 0 (encastrement), système réduit 2 × 2 sur (u2, u3) */
  function solve(P) {
    const k1 = P.A1 * P.E / P.L1, k2 = P.A2 * P.E / P.L2;
    const K = [[k1, -k1, 0], [-k1, k1 + k2, -k2], [0, -k2, k2]];
    const a = k1 + k2, b = -k2, d = k2, det = a * d - b * b; // [[a, b], [b, d]] {u2, u3} = {F2, F3}
    const u2 = (P.F2 * d - b * P.F3) / det, u3 = (a * P.F3 - b * P.F2) / det;
    const R1 = -k1 * u2, N1 = k1 * u2, N2 = k2 * (u3 - u2);
    return { k1, k2, K, u: [0, u2, u3], R1, N: [N1, N2], sig: [N1 / P.A1, N2 / P.A2], eps: [u2 / P.L1, (u3 - u2) / P.L2] };
  }
  ML.barre = { solve }; // exposé pour les tests

  ML.labs['barre-traction'] = el => {
    const { ctrl, view } = ML.panel(el, 'Les cinq étapes, avec vos propres valeurs',
      'Changez la force, les sections, les longueurs ou le matériau : les matrices, l’assemblage et les déplacements sont recalculés. Le mode exercice est coché : la solution se dévoile étape par étape. Décochez-le pour tout afficher d’un coup.', 'top');
    const P = { ...DEF }, sl = {}; let exo = true, etape = 0; // le mode exercice est actif à l'ouverture de la page
    const go = ML.scheduler(draw);
    const titre = t => ctrl.append(ML.h('div', { class: 'lab-group' }, t));
    const add = (k, o) => { sl[k] = ML.slider(ctrl, { ...o, value: P[k] }, v => { P[k] = v; go(); }); };
    titre('Chargement et matériau');
    add('F3', { label: 'Force au nœud 3', min: 0, max: 5000, step: 100, unit: 'N' });
    add('F2', { label: 'Force au nœud 2', min: -3000, max: 3000, step: 100, unit: 'N' });
    const mat = ML.select(ctrl, 'Matériau', [['210000', 'Acier, E = 210 000 N/mm²'], ['70000', 'Aluminium, E = 70 000 N/mm²'], ['110000', 'Titane, E = 110 000 N/mm²'], ['3000', 'Polymère, E = 3 000 N/mm²']], String(P.E), v => { P.E = +v; go(); });
    titre('Tronçon bas : élément 1');
    add('A1', { label: 'Section A₁', min: 5, max: 200, step: 5, unit: 'mm²' }); add('L1', { label: 'Longueur L₁', min: 10, max: 150, step: 5, unit: 'mm' });
    titre('Tronçon haut : élément 2');
    add('A2', { label: 'Section A₂', min: 5, max: 200, step: 5, unit: 'mm²' }); add('L2', { label: 'Longueur L₂', min: 10, max: 150, step: 5, unit: 'mm' });
    titre('Affichage');
    add('amp', { label: 'Amplification des déplacements', min: 0, max: 3000, step: 100, fmt: v => '×' + v });
    const chk = ML.check(ctrl, 'Mode exercice : dévoiler la solution étape par étape', true, v => { exo = v; etape = v ? 0 : 5; draw(); });
    ML.button(ctrl, 'Valeurs de l’exercice', () => { Object.assign(P, DEF); Object.keys(sl).forEach(k => sl[k].set(P[k])); mat.value = String(P.E); go(); }, 'btn small ghost');

    const cv = ML.canvas(view, 0.5);
    const nav = ML.h('div', { class: 'presets etapes' }); view.append(nav);
    const btnSuiv = ML.button(nav, 'Dévoiler l’étape suivante →', () => { etape = Math.min(5, etape + 1); draw(); }, 'btn small');
    const btnTout = ML.button(nav, 'Tout afficher', () => { etape = 5; draw(); }, 'btn small ghost');
    const btnCache = ML.button(nav, 'Tout masquer', () => { etape = 0; draw(); }, 'btn small ghost');
    const boxes = [1, 2, 3, 4].map(() => { const b = ML.h('div', { class: 'lab-block' }); view.append(b); return b; });
    const stats = ML.stats(view), note = ML.note(view);
    const n0 = v => ML.fr(v, 0), um = v => ML.fr(v * 1000, 2) + ' µm', mm = v => ML.fr(v, 5) + ' mm';
    const masque = (i, html) => etape >= i ? html : `<p class="lab-legend cache">Étape ${'①②③④⑤'[i - 1]} masquée : cherchez d’abord par vous-même, puis dévoilez-la.</p>`;

    function draw() {
      const S = solve(P), { k1, k2, K, u } = S;
      nav.style.display = exo ? '' : 'none'; btnSuiv.disabled = etape >= 5; btnSuiv.textContent = etape >= 5 ? 'Toutes les étapes sont affichées' : `Dévoiler l’étape ${'①②③④⑤'[etape]} →`;
      void btnTout; void btnCache; void chk;
      const montre = etape >= 5; // les déplacements ne sont dessinés qu'une fois la solution dévoilée

      /* --- dessin : modèle continu et modèle discret --- */
      { cv.ratio = cv.clientWidth < 520 ? 1.05 : 0.5;
        const { x, w, h } = cv.prep(), etroit = w < 520, Lt = P.L1 + P.L2, top = 62, bas = h - 44, sy = (bas - top) / (Lt * 1.18), Y = z => bas - z * sy;
        const dz = [0, u[1] * P.amp, u[2] * P.amp].map(v => montre ? v : 0), z = [0, P.L1, P.L1 + P.L2], zd = z.map((v, i) => v + dz[i]);
        const xc = etroit ? w * 0.36 : w * 0.27, xd = etroit ? w * 0.72 : w * 0.66, wmax = etroit ? w * 0.3 : w * 0.2, wA = A => Math.max(10, wmax * Math.sqrt(A / 200));
        x.font = '700 13px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillStyle = '#e04b5f'; x.fillText('Modèle continu', xc, 18); x.fillText('Modèle discret', xd, 18);
        // appui
        const appui = X => { x.fillStyle = '#38587b'; x.beginPath(); x.moveTo(X, bas); x.lineTo(X - 16, bas + 20); x.lineTo(X + 16, bas + 20); x.fill(); x.fillRect(X - 26, bas + 20, 52, 4); };
        appui(xc); appui(xd);
        // tronçons : contour initial en pointillés, forme déformée pleine
        [[0, 1, P.A1, '#38587b'], [1, 2, P.A2, '#007050']].forEach(([i, j, A, col], q) => {
          const ww = wA(A);
          x.setLineDash([4, 4]); x.strokeStyle = '#b8c2cc'; x.lineWidth = 1.2; x.strokeRect(xc - ww / 2, Y(z[j]), ww, Y(z[i]) - Y(z[j])); x.setLineDash([]);
          x.fillStyle = col + '33'; x.strokeStyle = col; x.lineWidth = 2; x.fillRect(xc - ww / 2, Y(zd[j]), ww, Y(zd[i]) - Y(zd[j])); x.strokeRect(xc - ww / 2, Y(zd[j]), ww, Y(zd[i]) - Y(zd[j]));
          x.fillStyle = col; x.font = '600 12px "Nunito Sans", sans-serif'; x.textAlign = 'right';
          const ym = (Y(z[i]) + Y(z[j])) / 2, xl = xc - wA(Math.max(P.A1, P.A2)) / 2 - 10;
          if (xl > 82) { x.fillText(`A${'₁₂'[q]} = ${n0(A)} mm²`, xl, ym - 3); x.fillText(`L${'₁₂'[q]} = ${n0(q ? P.L2 : P.L1)} mm`, xl, ym + 13); }
        });
        // forces
        const fleche = (X, y0, F, lab) => { if (!F) return; const s = F > 0 ? -1 : 1, L = 34; x.strokeStyle = x.fillStyle = '#e04b5f'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(X, y0 + s * 4); x.lineTo(X, y0 + s * L); x.stroke(); x.beginPath(); x.moveTo(X, y0 + s * (L + 6)); x.lineTo(X - 6, y0 + s * (L - 5)); x.lineTo(X + 6, y0 + s * (L - 5)); x.fill(); x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'left'; x.fillText(lab, X + 10, y0 + s * (L - 8) + 4); };
        fleche(xc, Y(zd[2]), P.F3, `${n0(P.F3)} N`); fleche(xd, Y(zd[2]), P.F3, `F₃ = ${n0(P.F3)} N`);
        if (P.F2) fleche(xd - 26, Y(zd[1]), P.F2, '');
        // modèle discret : ligne, nœuds initiaux (gris) et déplacés (rouge)
        x.strokeStyle = '#d8dee5'; x.lineWidth = 4; x.beginPath(); x.moveTo(xd, Y(z[0])); x.lineTo(xd, Y(z[2])); x.stroke();
        [[0, 1, '#38587b'], [1, 2, '#007050']].forEach(([i, j, col], q) => { x.strokeStyle = col; x.lineWidth = 4; x.beginPath(); x.moveTo(xd, Y(zd[i])); x.lineTo(xd, Y(zd[j])); x.stroke(); x.fillStyle = col; x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'right'; x.fillText(`Élément ${q + 1}`, xd - 14, (Y(zd[i]) + Y(zd[j])) / 2 + 4); });
        z.forEach((v, i) => { x.fillStyle = '#fff'; x.strokeStyle = '#b8c2cc'; x.lineWidth = 2; x.beginPath(); x.arc(xd, Y(v), 4, 0, 7); x.fill(); x.stroke();
          x.strokeStyle = '#e04b5f'; x.lineWidth = 2.5; x.beginPath(); x.arc(xd, Y(zd[i]), 6.5, 0, 7); x.fill(); x.stroke();
          x.fillStyle = '#012241'; x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'left';
          x.fillText(`Nœud ${i + 1}`, xd + 14, Y(zd[i]) + (i === 2 && P.F3 ? 16 : 4));
          if (!etroit || i) { x.font = '12px "Nunito Sans", sans-serif'; x.fillStyle = '#4b5d72'; x.fillText(i === 0 ? 'u₁ = 0 (encastré)' : montre ? `u${'₁₂₃'[i]} = ${um(u[i])}` : `u${'₁₂₃'[i]} = ?`, xd + 14 + (etroit ? 0 : 62), Y(zd[i]) + (i === 2 && P.F3 ? 16 : 4) + (etroit ? 15 : 0)); } });
        x.fillStyle = '#4b5d72'; x.font = '11px "Nunito Sans", sans-serif'; x.textAlign = 'left';
        x.fillText(montre ? `pointillés : forme initiale · déplacements amplifiés ×${P.amp}` : 'déformée affichée une fois la solution dévoilée', 8, h - 6);
      }

      /* --- ① matrices élémentaires --- */
      const ke = (k, a, b, cls) => `<table class="k-table mat ${cls}"><thead><tr><th></th><th>u<sub>${a}</sub></th><th>u<sub>${b}</sub></th></tr></thead><tbody><tr><th>u<sub>${a}</sub></th><td>${n0(k)}</td><td>${n0(-k)}</td></tr><tr><th>u<sub>${b}</sub></th><td>${n0(-k)}</td><td>${n0(k)}</td></tr></tbody></table>`;
      boxes[0].innerHTML = `<h4>① Matrices de rigidité élémentaires</h4>` + masque(1, `<div class="mat-row">
        <div><p class="lab-legend">Élément 1 : k₁ = A₁E/L₁ = ${n0(P.A1)} × ${n0(P.E)} / ${n0(P.L1)} = <b>${n0(k1)} N/mm</b></p>${ke(k1, 1, 2, 'e1')}</div>
        <div><p class="lab-legend">Élément 2 : k₂ = A₂E/L₂ = ${n0(P.A2)} × ${n0(P.E)} / ${n0(P.L2)} = <b>${n0(k2)} N/mm</b></p>${ke(k2, 2, 3, 'e2')}</div></div>`);

      /* --- ② assemblage --- */
      const cel = (i, j) => { const e1 = i < 2 && j < 2, e2 = i > 0 && j > 0, v = K[i][j]; return `<td class="${e1 && e2 ? 'e12' : e1 ? 'e1' : e2 ? 'e2' : 'z'}">${e1 && e2 ? `${n0(k1)} + ${n0(k2)}<br><b>= ${n0(v)}</b>` : n0(v)}</td>`; };
      boxes[1].innerHTML = `<h4>② Assemblage : K = K₁ + K₂</h4>` + masque(2, `<div class="tbl-wrap"><table class="k-table mat"><thead><tr><th></th><th>u<sub>1</sub></th><th>u<sub>2</sub></th><th>u<sub>3</sub></th></tr></thead><tbody>
        ${[0, 1, 2].map(i => `<tr><th>u<sub>${i + 1}</sub></th>${[0, 1, 2].map(j => cel(i, j)).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="lab-legend"><span class="pastille e1"></span>apport de l’élément 1 <span class="pastille e2"></span>apport de l’élément 2 <span class="pastille e12"></span>nœud 2, commun aux deux éléments : les raideurs s’additionnent. Les nœuds 1 et 3 ne sont reliés par aucun élément : terme nul.</p>`);

      /* --- ③ ④ chargement et inconnues --- */
      const col = (vals, cls = '') => `<table class="k-table mat vec ${cls}"><tbody>${vals.map(v => `<tr><td>${v}</td></tr>`).join('')}</tbody></table>`;
      boxes[2].innerHTML = `<h4>③ ④ Vecteur des forces et vecteur des déplacements</h4><div class="mat-row eq">
        <div>${masque(3, col(['F₁ = R₁ (réaction, inconnue)', `F₂ = ${n0(P.F2)} N`, `F₃ = ${n0(P.F3)} N`]))}</div><span class="op">et</span>
        <div>${masque(4, col(['u₁ = 0 (encastrement)', 'u₂ = ?', 'u₃ = ?']))}</div></div>` + (etape >= 4 ? `
        <p class="lab-legend">À chaque nœud, on connaît soit la force, soit le déplacement, jamais les deux : au nœud 1 le déplacement est imposé et la réaction est inconnue ; aux nœuds 2 et 3 les forces sont données et les déplacements sont inconnus.</p>` : '');

      /* --- ⑤ résolution --- */
      boxes[3].innerHTML = `<h4>⑤ Résolution : {F} = [K] {u}</h4>` + masque(5, `<p class="lab-legend">Comme u₁ = 0, on supprime la première ligne et la première colonne. Il reste deux équations à deux inconnues :</p>
        <div class="mat-row eq"><div><table class="k-table mat"><tbody><tr><td class="e12">${n0(k1 + k2)}</td><td class="e2">${n0(-k2)}</td></tr><tr><td class="e2">${n0(-k2)}</td><td class="e2">${n0(k2)}</td></tr></tbody></table></div><span class="op">×</span>
        <div>${col(['u₂', 'u₃'])}</div><span class="op">=</span><div>${col([n0(P.F2), n0(P.F3)])}</div></div>
        <p class="lab-legend sol">u₂ = (F₂ + F₃) / k₁ = ${n0(P.F2 + P.F3)} / ${n0(k1)} = <b>${mm(u[1])}</b>, soit ${um(u[1])}<br>
        u₃ = u₂ + F₃ / k₂ = ${ML.fr(u[1], 5)} + ${n0(P.F3)} / ${n0(k2)} = <b>${mm(u[2])}</b>, soit ${um(u[2])}<br>
        Réaction : R₁ = −k₁ · u₂ = <b>${n0(S.R1)} N</b> (elle équilibre les forces appliquées)</p>`);

      stats(montre ? [
        ['Déplacement u₂', um(u[1]), '', mm(u[1])], ['Déplacement u₃', um(u[2]), 'g', mm(u[2])], ['Réaction R₁', n0(S.R1) + ' N'],
        ['Contrainte, élément 1', ML.fr(S.sig[0], 1) + ' MPa', Math.abs(S.sig[0]) < 235 ? 'g' : 'r', `N₁/A₁ = ${n0(S.N[0])} / ${n0(P.A1)}`], ['Contrainte, élément 2', ML.fr(S.sig[1], 1) + ' MPa', Math.abs(S.sig[1]) < 235 ? 'g' : 'r', `N₂/A₂ = ${n0(S.N[1])} / ${n0(P.A2)}`],
        ['Déformations ε₁ / ε₂', `${ML.fr(S.eps[0] * 1e6, 0)} / ${ML.fr(S.eps[1] * 1e6, 0)}`, '', 'en millionièmes (µm/m)'],
      ] : [['Déplacement u₂', '?'], ['Déplacement u₃', '?'], ['Réaction R₁', '?']]);
      const defaut = Object.keys(DEF).every(k => k === 'amp' || P[k] === DEF[k]);
      note(!montre ? 'Mode exercice : calculez k₁ et k₂, assemblez la matrice 3 × 3, écrivez les vecteurs, puis résolvez. Dévoilez chaque étape pour vérifier.'
        : defaut ? 'Données de l’exercice : le tronçon du haut, de section 2,5 fois plus petite, est 2,5 fois moins raide. Il s’allonge 2,5 fois plus (11,9 µm contre 4,8 µm) et sa contrainte est 2,5 fois plus élevée (50 MPa contre 20 MPa).'
          : P.F2 ? 'Une force au nœud 2 ne charge que l’élément 1 : l’élément 2 ne « voit » que F₃. Le vecteur des forces change, la matrice de rigidité, elle, ne change pas.'
            : 'Ici la solution par éléments finis est exacte : dans une barre de section constante chargée à ses extrémités, le déplacement varie réellement de façon linéaire, ce que l’élément à deux nœuds sait représenter.');
    }
    draw(); ML.onResize(draw);
  };
})();
