/* Laboratoire « tout le processus sur un cas » : une plaque encastrée, maillée en quadrangles (Q4, contraintes planes),
   suivie d'un bout à l'autre des 8 étapes d'un calcul par éléments finis : global -> local -> global. */
(() => {
  const ETAPES = ['Maillage', 'Matrice élémentaire', 'Assemblage', 'Chargement', 'Conditions aux limites', 'Résolution', 'Déformations et contraintes', 'Analyse des résultats'];
  const GEO = { L: 200, H: 50, t: 10, E: 210000, nu: 0.3 }; // mm, N/mm² : plaque d'acier 200 x 50 x 10

  /* Matrice de rigidité 8 x 8 d'un quadrangle rectangulaire a x b (intégration de Gauss 2 x 2) et matrice B au centre */
  function elementQ4(a, b) {
    const { E, nu, t } = GEO, c = E / (1 - nu * nu), D = [[c, c * nu, 0], [c * nu, c, 0], [0, 0, c * (1 - nu) / 2]];
    const xi = [-1, 1, 1, -1], et = [-1, -1, 1, 1];
    const Bm = (x, y) => { const B = [new Array(8).fill(0), new Array(8).fill(0), new Array(8).fill(0)];
      for (let i = 0; i < 4; i++) { const dx = xi[i] * (1 + et[i] * y) / (2 * a), dy = et[i] * (1 + xi[i] * x) / (2 * b); B[0][2 * i] = dx; B[1][2 * i + 1] = dy; B[2][2 * i] = dy; B[2][2 * i + 1] = dx; } return B; };
    const Ke = Array.from({ length: 8 }, () => new Array(8).fill(0)), g = 1 / Math.sqrt(3);
    for (const x of [-g, g]) for (const y of [-g, g]) { const B = Bm(x, y), DB = D.map(r => B[0].map((_, j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) Ke[i][j] += (B[0][i] * DB[0][j] + B[1][i] * DB[1][j] + B[2][i] * DB[2][j]) * t * a * b / 4; }
    return { Ke, D, B0: Bm(0, 0) };
  }
  /* Modèle complet : maillage, assemblage, chargement, conditions aux limites, résolution, contraintes */
  function modele(nx, ny, F, charge) {
    const { L, H } = GEO, a = L / nx, b = H / ny, nn = (nx + 1) * (ny + 1), nd = 2 * nn, noeud = (i, j) => i * (ny + 1) + j;
    const xy = n => [Math.floor(n / (ny + 1)) * a, (n % (ny + 1)) * b];
    const els = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) els.push([noeud(i, j), noeud(i + 1, j), noeud(i + 1, j + 1), noeud(i, j + 1)]);
    const ddl = e => els[e].flatMap(n => [2 * n, 2 * n + 1]), { Ke, D, B0 } = elementQ4(a, b);
    const K = new Float64Array(nd * nd);
    els.forEach((_, e) => { const d = ddl(e); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) K[d[i] * nd + d[j]] += Ke[i][j]; });
    // chargement : force totale F vers le bas, répartie sur des nœuds
    const Fv = new Float64Array(nd), charges = [];
    const repartir = liste => { const w = liste.map((_, k) => k === 0 || k === liste.length - 1 ? 0.5 : 1), s = w.reduce((p, q) => p + q, 0); liste.forEach((n, k) => { Fv[2 * n + 1] -= F * w[k] / s; charges.push(n); }); };
    if (charge === 'coin') { Fv[2 * noeud(nx, ny) + 1] -= F; charges.push(noeud(nx, ny)); }
    else if (charge === 'dessus') repartir(Array.from({ length: nx + 1 }, (_, i) => noeud(i, ny)));
    else repartir(Array.from({ length: ny + 1 }, (_, j) => noeud(nx, j)));
    // encastrement du bord gauche
    const bloque = new Uint8Array(nd); for (let j = 0; j <= ny; j++) { bloque[2 * noeud(0, j)] = 1; bloque[2 * noeud(0, j) + 1] = 1; }
    const libres = []; for (let g = 0; g < nd; g++) if (!bloque[g]) libres.push(g);
    // résolution du système réduit par la méthode de Cholesky
    const m = libres.length, A = new Float64Array(m * m), y = new Float64Array(m);
    for (let i = 0; i < m; i++) { y[i] = Fv[libres[i]]; for (let j = 0; j < m; j++) A[i * m + j] = K[libres[i] * nd + libres[j]]; }
    for (let j = 0; j < m; j++) { let s = A[j * m + j]; for (let k = 0; k < j; k++) s -= A[j * m + k] ** 2; const d = Math.sqrt(s); A[j * m + j] = d;
      for (let i = j + 1; i < m; i++) { let v = A[i * m + j]; for (let k = 0; k < j; k++) v -= A[i * m + k] * A[j * m + k]; A[i * m + j] = v / d; } }
    for (let i = 0; i < m; i++) { let s = y[i]; for (let k = 0; k < i; k++) s -= A[i * m + k] * y[k]; y[i] = s / A[i * m + i]; }
    for (let i = m - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < m; k++) s -= A[k * m + i] * y[k]; y[i] = s / A[i * m + i]; }
    const U = new Float64Array(nd); libres.forEach((g, i) => { U[g] = y[i]; });
    // quantités dérivées, au centre de chaque élément : déformations, contraintes, Von Mises
    const sig = els.map((_, e) => { const u = ddl(e).map(g => U[g]), eps = B0.map(r => r.reduce((s, v, i) => s + v * u[i], 0)), s = D.map(r => r[0] * eps[0] + r[1] * eps[1] + r[2] * eps[2]);
      return { eps, s, vm: Math.sqrt(s[0] * s[0] - s[0] * s[1] + s[1] * s[1] + 3 * s[2] * s[2]), u }; });
    let Ry = 0; for (let g = 0; g < nd; g++) if (bloque[g] && g % 2) { let r = -Fv[g]; for (let j = 0; j < nd; j++) r += K[g * nd + j] * U[j]; Ry += r; }
    const mil = ny % 2 ? 0.5 * (U[2 * noeud(nx, (ny - 1) / 2) + 1] + U[2 * noeud(nx, (ny + 1) / 2) + 1]) : U[2 * noeud(nx, ny / 2) + 1];
    return { nx, ny, a, b, nn, nd, noeud, xy, els, ddl, Ke, K, Fv, charges, bloque, libres, U, sig, Ry, fleche: mil };
  }
  /* Théorie des poutres (avec la correction d'effort tranchant) pour comparaison */
  function theorie(F, charge) {
    const { L, H, t, E, nu } = GEO, I = t * H ** 3 / 12, GA = E / (2 * (1 + nu)) * t * H * 5 / 6;
    return charge === 'dessus' ? { fleche: -(F * L ** 3 / (8 * E * I) + F * L / (2 * GA)), I, M: x => F * (L - x) ** 2 / (2 * L) }
      : { fleche: -(F * L ** 3 / (3 * E * I) + F * L / GA), I, M: x => F * (L - x) };
  }
  ML.processus = { modele, theorie, elementQ4 }; // exposé pour les tests

  ML.labs.processus = el => {
    const { ctrl, view } = ML.panel(el, 'Un calcul complet, étape par étape',
      'Une plaque d’acier de 200 × 50 × 10 mm, encastrée à gauche et chargée vers le bas. Parcourez les 8 étapes : à gauche la structure, à droite le système [K]·{U} = {F} qui se construit puis se résout.', 'top');
    const S = { nx: 8, ny: 3, F: 1000, charge: 'bout', amp: 150, etape: 1, sel: 0, nAss: 0, champ: 'sxx' };
    let M = null, T = null, anim = null, conv = null, survol = -1;
    const go = ML.scheduler(draw), refaire = () => { M = null; conv = null; go(); };
    ML.slider(ctrl, { label: 'Éléments sur la longueur', min: 2, max: 16, value: S.nx }, v => { S.nx = v; refaire(); });
    ML.slider(ctrl, { label: 'Éléments dans la hauteur', min: 1, max: 8, value: S.ny }, v => { S.ny = v; refaire(); });
    ML.select(ctrl, 'Chargement', [['bout', 'Force répartie sur le bord droit'], ['coin', 'Force ponctuelle au coin supérieur droit'], ['dessus', 'Charge répartie sur le dessus']], S.charge, v => { S.charge = v; refaire(); });
    ML.slider(ctrl, { label: 'Force totale', min: 100, max: 5000, step: 100, value: S.F, unit: 'N' }, v => { S.F = v; refaire(); });
    ML.slider(ctrl, { label: 'Amplification de la déformée', min: 0, max: 500, step: 10, value: S.amp, fmt: v => '×' + v }, v => { S.amp = v; go(); });

    const pas = ML.h('div', { class: 'etapes-nav' }); view.append(pas);
    ETAPES.forEach((t, i) => { const b = ML.h('button', { type: 'button', class: 'etape-btn' }, ML.h('b', {}, String(i + 1)), ML.h('span', {}, t)); b.addEventListener('click', () => aller(i + 1)); pas.append(b); });
    const titre = ML.h('h4', { class: 'etape-titre' }); view.append(titre);
    const expl = ML.h('p', { class: 'etape-expl' }); view.append(expl);
    const grille = ML.h('div', { class: 'proc-grid' }); view.append(grille);
    const cg = ML.canvas(grille, 0.56), cd = ML.canvas(grille, 0.76);
    const outils = ML.h('div', { class: 'presets etapes' }); view.append(outils);
    const info = ML.h('div', { class: 'lab-block' }); view.append(info);
    const stats = ML.stats(view);
    const navBas = ML.h('div', { class: 'row etape-suiv' }); view.append(navBas);
    const bPrec = ML.button(navBas, '← Étape précédente', () => aller(S.etape - 1), 'btn small ghost'), bSuiv = ML.button(navBas, 'Étape suivante →', () => aller(S.etape + 1), 'btn small');
    cg.style.touchAction = 'manipulation'; cg.style.cursor = 'pointer';

    function aller(n) { stopAnim(); S.etape = Math.max(1, Math.min(8, n)); if (S.etape === 3) S.nAss = 0; draw(); if (S.etape === 3) lancerAnim(); }
    function stopAnim() { if (anim) { clearInterval(anim); anim = null; } }
    function lancerAnim() { stopAnim(); S.nAss = 0; const n = M.els.length, dt = Math.max(25, Math.min(160, 4000 / n)); anim = setInterval(() => { S.nAss++; if (S.nAss >= n) { S.nAss = n; stopAnim(); } draw(); }, dt); }

    const TXT = [
      n => `<b>Du global…</b> La plaque est découpée en ${M.els.length} éléments quadrangles reliés par ${M.nn} nœuds. Chaque nœud peut se déplacer dans deux directions (u et v) : le problème a ${M.nd} degrés de liberté, soit autant d’inconnues possibles. À droite, la matrice [K] de ${M.nd} × ${M.nd} est encore vide.`,
      n => `<b>… au local.</b> On isole un élément (cliquez sur un autre élément pour le changer). Ses 4 nœuds portent 8 degrés de liberté : sa matrice de rigidité [K<sub>e</sub>] est de taille 8 × 8 et relie les déplacements de ses nœuds aux forces à ses nœuds, [K<sub>e</sub>]·{u<sub>e</sub>} = {F<sub>e</sub>}. Elle ne dépend que du matériau, de l’épaisseur et de la forme de l’élément : ici, tous les éléments ont la même.`,
      n => `<b>Retour au global.</b> Chaque matrice élémentaire est ajoutée dans la matrice globale [K], aux lignes et aux colonnes de ses 8 degrés de liberté. Les raideurs s’additionnent aux nœuds partagés. La matrice se remplit le long de sa diagonale : elle est creuse, car un nœud n’est relié qu’à ses voisins.`,
      n => `Les forces extérieures sont rangées dans le vecteur {F}, une valeur par degré de liberté. Ici, ${ML.fr(S.F, 0)} N vers le bas ${S.charge === 'coin' ? 'sur un seul nœud' : `répartis sur ${M.charges.length} nœuds`} : seules ${M.charges.length} valeurs de {F} sont non nulles.`,
      n => `Sans appui, la plaque pourrait se déplacer librement et [K] ne serait pas inversible. L’encastrement bloque les ${M.nd - M.libres.length} degrés de liberté du bord gauche : leurs déplacements valent 0, on supprime leurs lignes et leurs colonnes (en gris). Il reste ${M.libres.length} équations à ${M.libres.length} inconnues.`,
      n => `On résout [K]·{U} = {F}, c’est-à-dire {U} = [K]⁻¹·{F} : résoudre le système, c’est chercher les déplacements des nœuds. La plaque se déforme (déplacements amplifiés ×${S.amp}) et le vecteur {U} est maintenant connu.`,
      n => `Les déformations puis les contraintes se déduisent des déplacements, élément par élément : {ε} = [B]·{u<sub>e</sub>}, puis {σ} = [D]·{ε}. Cliquez sur un élément pour lire ses valeurs. À droite, la contrainte σ<sub>xx</sub> de la rangée du haut est comparée à la théorie des poutres.`,
      n => `Dernière étape, la plus importante : vérifier et interpréter. L’équilibre est-il respecté ? Les ordres de grandeur sont-ils cohérents avec un calcul simple ? Le résultat dépend-il encore du maillage ? À droite, la flèche calculée pour des maillages de plus en plus fins.`,
    ];

    function vue(x, w, h) { // repère de dessin de la plaque
      const { L, H } = GEO, mg = w < 420 ? 34 : 60, mgD = mg + (S.etape === 7 ? 34 : 0), sc = Math.min((w - mg - mgD) / L, (h - 110) / H), ox = mg + (w - mg - mgD - L * sc) / 2, oy = h / 2 + H * sc / 2 + (S.etape >= 6 ? -14 : 0);
      const defo = S.etape >= 6, P = n => { const p = M.xy(n), k = defo ? S.amp : 0; return [ox + (p[0] + k * M.U[2 * n]) * sc, oy - (p[1] + k * M.U[2 * n + 1]) * sc]; };
      return { sc, ox, oy, P };
    }
    function dessinStructure() {
      const { x, w, h } = cg.prep(), V = vue(x, w, h), { P } = V, e7 = S.etape === 7, champ = S.champ;
      T = { V, w, h };
      let vmin = 0, vmax = 1, map = 'rdbu';
      if (e7) { const vals = M.sig.map(s => champ === 'vm' ? s.vm : s.s[{ sxx: 0, syy: 1, txy: 2 }[champ]]); vmax = Math.max(...vals.map(Math.abs), 1e-9); vmin = champ === 'vm' ? 0 : -vmax; map = champ === 'vm' ? 'inferno' : 'rdbu'; }
      const umax = Math.max(...Array.from({ length: M.nn }, (_, n) => Math.hypot(M.U[2 * n], M.U[2 * n + 1])), 1e-12), f = ML.cmap(map), fu = ML.cmap('viridis');
      if (S.etape >= 6) { x.strokeStyle = '#d8dee5'; x.setLineDash([4, 4]); x.strokeRect(V.ox, V.oy - GEO.H * V.sc, GEO.L * V.sc, GEO.H * V.sc); x.setLineDash([]); }
      M.els.forEach((el_, e) => {
        const pts = el_.map(P); x.beginPath(); pts.forEach((p, k) => k ? x.lineTo(...p) : x.moveTo(...p)); x.closePath();
        let col = '#eef2f6';
        if (S.etape === 2) col = e === S.sel ? '#febfcc' : '#eef2f6';
        else if (S.etape === 3) col = e < S.nAss - (anim ? 1 : 0) ? '#bfe3d5' : e === S.nAss - 1 && anim ? '#febfcc' : '#eef2f6';
        else if (S.etape === 6) { const m = el_.reduce((s, n) => s + Math.hypot(M.U[2 * n], M.U[2 * n + 1]), 0) / 4; col = ML.css(fu(m / umax)); }
        else if (e7) { const s = M.sig[e], v = champ === 'vm' ? s.vm : s.s[{ sxx: 0, syy: 1, txy: 2 }[champ]]; col = ML.css(f((v - vmin) / (vmax - vmin))); }
        else if (S.etape === 8) col = '#dfe8f1';
        x.fillStyle = col; x.fill(); x.strokeStyle = e === survol && e7 ? '#012241' : 'rgba(1,34,65,.55)'; x.lineWidth = e === survol && e7 ? 2.5 : 1; x.stroke();
      });
      // nœuds
      const petit = M.nn <= 60;
      for (let n = 0; n < M.nn; n++) { const p = P(n), fixe = S.etape >= 5 && M.bloque[2 * n]; x.fillStyle = fixe ? '#38587b' : '#fff'; x.strokeStyle = '#e04b5f'; x.lineWidth = 1.6; x.beginPath(); x.arc(...p, petit ? 3.6 : 2.4, 0, 7); x.fill(); x.stroke(); }
      if (S.etape === 1 && M.nn <= 45) { x.fillStyle = '#4b5d72'; x.font = '10px "Nunito Sans", sans-serif'; x.textAlign = 'left'; for (let n = 0; n < M.nn; n++) { const p = P(n); x.fillText(String(n + 1), p[0] + 5, p[1] - 5); } }
      if (S.etape === 2) { x.fillStyle = '#012241'; x.font = '700 11px "Nunito Sans", sans-serif'; x.textAlign = 'center'; M.els[S.sel].forEach((n, k) => { const p = P(n); x.fillText(String(k + 1), p[0] + (k === 0 || k === 3 ? -9 : 9), p[1] + (k < 2 ? 14 : -7)); }); }
      // encastrement (à partir de l'étape 5)
      if (S.etape >= 5) { const a = P(M.noeud(0, 0)), b = P(M.noeud(0, M.ny)); x.strokeStyle = '#38587b'; x.lineWidth = 4; x.beginPath(); x.moveTo(a[0] - 3, a[1] + 8); x.lineTo(b[0] - 3, b[1] - 8); x.stroke(); x.lineWidth = 1.5; for (let y = b[1] - 6; y < a[1] + 8; y += 8) { x.beginPath(); x.moveTo(a[0] - 4, y); x.lineTo(a[0] - 13, y + 8); x.stroke(); } }
      // forces (à partir de l'étape 4)
      if (S.etape >= 4) { const fm = Math.max(...Array.from(M.Fv).map(Math.abs));
        M.charges.forEach(n => { const p = P(n), l = 12 + 26 * Math.abs(M.Fv[2 * n + 1]) / fm; x.strokeStyle = x.fillStyle = '#e04b5f'; x.lineWidth = 2; x.beginPath(); x.moveTo(p[0], p[1] - 6 - l); x.lineTo(p[0], p[1] - 9); x.stroke(); x.beginPath(); x.moveTo(p[0], p[1] - 5); x.lineTo(p[0] - 4.5, p[1] - 13); x.lineTo(p[0] + 4.5, p[1] - 13); x.fill(); });
        x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'right'; x.fillStyle = '#e04b5f'; x.fillText(`F = ${ML.fr(S.F, 0)} N`, w - (S.etape === 7 ? 60 : 8), 18); }
      x.fillStyle = '#4b5d72'; x.font = '11px "Nunito Sans", sans-serif'; x.textAlign = 'left';
      x.fillText(S.etape === 6 ? 'couleur : amplitude du déplacement' : e7 ? `couleur : ${{ sxx: 'σxx', syy: 'σyy', txy: 'τxy', vm: 'Von Mises' }[champ]} par élément (MPa)` : S.etape === 2 ? 'cliquez sur un élément pour l’isoler' : S.etape === 3 ? 'vert : éléments déjà assemblés' : '', 8, h - 8);
      if (e7) ML.colorbar(x, w - 46, 26, 10, Math.min(110, h - 60), map, vmin, vmax, '', v => ML.fr(v, Math.abs(vmax) < 10 ? 1 : 0));
    }
    function dessinSysteme() {
      const { x, w, h } = cd.prep(), n = M.nd, e = S.etape;
      if (e === 2) { // l'élément isolé, agrandi
        const s = Math.min(w, h) * 0.36, r = M.a / M.b, ww = r >= 1 ? s : s * r, hh = r >= 1 ? s / r : s, cx = w / 2, cy = h / 2 + 6, q = [[cx - ww / 2, cy + hh / 2], [cx + ww / 2, cy + hh / 2], [cx + ww / 2, cy - hh / 2], [cx - ww / 2, cy - hh / 2]];
        x.fillStyle = '#febfcc'; x.strokeStyle = '#012241'; x.lineWidth = 2; x.beginPath(); q.forEach((p, k) => k ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill(); x.stroke();
        const fleche = (x0, y0, x1, y1) => { const d = Math.atan2(y1 - y0, x1 - x0); x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke(); x.beginPath(); x.moveTo(x1, y1); x.lineTo(x1 - 8 * Math.cos(d - 0.45), y1 - 8 * Math.sin(d - 0.45)); x.lineTo(x1 - 8 * Math.cos(d + 0.45), y1 - 8 * Math.sin(d + 0.45)); x.fill(); };
        q.forEach((p, k) => { const dx = k === 0 || k === 3 ? -1 : 1, dy = k < 2 ? 1 : -1; // dx, dy : vers l'extérieur de l'élément
          // degrés de liberté dessinés dans leur sens positif : u vers la droite, v vers le haut
          x.strokeStyle = x.fillStyle = '#007050'; x.lineWidth = 2.2; fleche(p[0], p[1], p[0] + 32, p[1]); fleche(p[0], p[1], p[0], p[1] - 32);
          x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText(`u${'₁₂₃₄'[k]}`, p[0] + 42, p[1] + (dy > 0 ? 15 : -7)); x.fillText(`v${'₁₂₃₄'[k]}`, p[0] + 13 * dx, p[1] - 36);
          x.fillStyle = '#fff'; x.strokeStyle = '#e04b5f'; x.lineWidth = 2.5; x.beginPath(); x.arc(...p, 7, 0, 7); x.fill(); x.stroke();
          x.fillStyle = '#012241'; x.font = '700 12px "Nunito Sans", sans-serif'; x.fillText(`nœud ${k + 1}`, p[0] + (dx < 0 ? -34 : 36), p[1] + 22 * dy + (dy > 0 ? 6 : 0)); });
        x.fillStyle = '#012241'; x.font = '700 13px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText(`Élément ${S.sel + 1} isolé : 4 nœuds, 8 degrés de liberté`, w / 2, 18);
        x.font = '12px "Nunito Sans", sans-serif'; x.fillStyle = '#4b5d72'; x.fillText(`${ML.fr(M.a, 1)} × ${ML.fr(M.b, 1)} mm, épaisseur ${GEO.t} mm`, w / 2, h - 10);
        return;
      }
      if (e === 7) { // sigma_xx de la rangée du haut, comparée à la théorie des poutres
        const th = theorie(S.F, S.charge), yc = GEO.H / 2 - M.b / 2, X = [], Y = [];
        for (let i = 0; i < M.nx; i++) { X.push((i + 0.5) * M.a); Y.push(M.sig[i * M.ny + M.ny - 1].s[0]); }
        const xs = ML.linspace(0, GEO.L, 60);
        ML.plot(cd, { title: 'σxx dans la rangée du haut (MPa)', xlabel: 'x (mm)', ylabel: 'σxx', xmin: 0, xmax: GEO.L, series: [
          { x: xs, y: xs.map(v => th.M(v) * yc / th.I), label: 'théorie des poutres', color: '#012241', dash: [6, 4], width: 1.6 }, { x: X, y: Y, label: 'éléments finis', points: true, color: '#e04b5f' }] });
        return;
      }
      if (e === 8) { // convergence de la flèche avec le maillage
        if (!conv) { conv = [[2, 1], [4, 1], [8, 2], [12, 3], [16, 4], [24, 6], [32, 8]].map(([a, b]) => { const m = modele(a, b, S.F, S.charge); return { nd: m.nd, f: m.fleche }; }); }
        const th = theorie(S.F, S.charge).fleche;
        ML.plot(cd, { title: 'Flèche en bout selon le maillage (mm)', xlabel: 'nombre de degrés de liberté', ylabel: 'flèche', logx: true, series: [
          { x: conv.map(c => c.nd), y: conv.map(c => c.f), points: true, label: 'éléments finis', color: '#007050' },
          { x: [M.nd], y: [M.fleche], line: false, points: true, r: 7, label: 'votre maillage', color: '#e04b5f' }],
          hlines: [{ y: th, color: '#012241', label: 'théorie des poutres' }] });
        return;
      }
      // le système [K]{U} = {F} : matrice (motif de remplissage), vecteurs U et F
      const cote = Math.min(w - 96, h - 46), X0 = 8, Y0 = 34, img = x.createImageData(n, n), d = img.data;
      const actif = new Uint8Array(n * n), courant = new Uint8Array(n * n);
      const nb = e === 3 ? S.nAss : e >= 4 ? M.els.length : 0;
      for (let q = 0; q < nb; q++) { const dd = M.ddl(q); for (const i of dd) for (const j of dd) { actif[i * n + j] = 1; if (e === 3 && anim && q === nb - 1) courant[i * n + j] = 1; } }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const k = (i * n + j) * 4, gris = e >= 5 && (M.bloque[i] || M.bloque[j]);
        let c = [249, 241, 230]; if (courant[i * n + j]) c = [224, 75, 95]; else if (actif[i * n + j]) c = gris ? [200, 208, 216] : [1, 34, 65]; else if (gris) c = [232, 236, 240];
        d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = 255; }
      const tmp = document.createElement('canvas'); tmp.width = n; tmp.height = n; tmp.getContext('2d').putImageData(img, 0, 0);
      x.imageSmoothingEnabled = false; x.drawImage(tmp, X0, Y0, cote, cote); x.imageSmoothingEnabled = true; x.strokeStyle = '#012241'; x.lineWidth = 1; x.strokeRect(X0, Y0, cote, cote);
      const bande = (Xb, val, lab) => { for (let i = 0; i < n; i++) { x.fillStyle = val(i); x.fillRect(Xb, Y0 + i * cote / n, 16, Math.ceil(cote / n)); } x.strokeStyle = '#012241'; x.strokeRect(Xb, Y0, 16, cote); x.fillStyle = '#012241'; x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText(lab, Xb + 8, Y0 - 8); };
      const um = Math.max(...Array.from(M.U).map(Math.abs), 1e-12), fu = ML.cmap('rdbu');
      bande(X0 + cote + 14, i => e >= 5 && M.bloque[i] ? '#c8d0d8' : e >= 6 ? ML.css(fu(0.5 + 0.5 * M.U[i] / um)) : '#f9f1e6', '{U}');
      bande(X0 + cote + 52, i => e >= 4 && M.Fv[i] !== 0 ? '#e04b5f' : e >= 5 && M.bloque[i] ? '#c8d0d8' : '#f9f1e6', '{F}');
      x.fillStyle = '#012241'; x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText(`[K] : ${n} × ${n}`, X0 + cote / 2, Y0 - 8); x.fillText('=', X0 + cote + 41, Y0 + cote / 2);
      x.font = '11px "Nunito Sans", sans-serif'; x.fillStyle = '#4b5d72'; x.textAlign = 'left';
      x.fillText(e === 1 ? 'matrice vide : rien n’est encore assemblé' : e === 3 ? `${nb} élément${nb > 1 ? 's' : ''} assemblé${nb > 1 ? 's' : ''} sur ${M.els.length}` : e === 4 ? 'rouge : forces non nulles' : e === 5 ? 'gris : lignes et colonnes supprimées' : 'couleur de {U} : déplacement de chaque degré de liberté', X0, Y0 + cote + 14);
    }
    function draw() {
      if (!M) { M = modele(S.nx, S.ny, S.F, S.charge); S.sel = Math.min(S.sel, M.els.length - 1); if (S.sel === 0) S.sel = Math.min(M.els.length - 1, M.ny - 1 + M.ny * Math.floor(M.nx / 3)); S.nAss = M.els.length; }
      const e = S.etape, th = theorie(S.F, S.charge);
      [...pas.children].forEach((b, i) => { b.setAttribute('aria-current', i + 1 === e ? 'step' : 'false'); b.classList.toggle('fait', i + 1 < e); });
      titre.textContent = `Étape ${e} sur 8 : ${['création et lecture du maillage', 'matrice de raideur d’un élément', 'assemblage de la matrice globale [K]', 'construction du vecteur chargement {F}', 'prise en compte des conditions aux limites', 'résolution du système [K]·{U} = {F}', 'calcul des déformations et des contraintes', 'écriture et analyse des résultats'][e - 1]}`;
      expl.innerHTML = TXT[e - 1]();
      bPrec.disabled = e === 1; bSuiv.disabled = e === 8;
      dessinStructure(); dessinSysteme();
      // outils propres à l'étape
      outils.replaceChildren();
      if (e === 3) ML.button(outils, anim ? '⏸ Pause' : '▶ Rejouer l’assemblage', () => { if (anim) { stopAnim(); draw(); } else lancerAnim(); }, 'btn small');
      if (e === 7) [['sxx', 'σxx'], ['syy', 'σyy'], ['txy', 'τxy'], ['vm', 'Von Mises']].forEach(([k, l]) => { const b = ML.button(outils, l, () => { S.champ = k; draw(); }, 'chip'); b.setAttribute('aria-pressed', S.champ === k); });
      // détail
      const num = v => Math.abs(v) < 1e-6 ? '0' : ML.sci(v);
      if (e === 2) { const lab = [1, 2, 3, 4].flatMap(k => [`u<sub>${k}</sub>`, `v<sub>${k}</sub>`]);
        info.innerHTML = `<h4>Matrice de rigidité de l’élément [K<sub>e</sub>] (N/mm)</h4><div class="tbl-wrap"><table class="k-table"><thead><tr><th></th>${lab.map(l => `<th>${l}</th>`).join('')}</tr></thead><tbody>${M.Ke.map((r, i) => `<tr><th>${lab[i]}</th>${r.map(v => `<td>${num(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="lab-legend">Degrés de liberté globaux de cet élément : ${M.ddl(S.sel).map(g => g + 1).join(', ')}. C’est à ces lignes et à ces colonnes que la matrice sera ajoutée dans [K].</p>`; }
      else if (e === 7) { const q = survol >= 0 ? survol : S.sel, s = M.sig[q];
        info.innerHTML = `<h4>Élément ${q + 1}${survol >= 0 ? '' : ' (cliquez sur un autre élément pour en changer)'}</h4><p class="lab-legend sol">Déformations au centre : ε<sub>xx</sub> = ${ML.fr(s.eps[0] * 1e6, 0)} · ε<sub>yy</sub> = ${ML.fr(s.eps[1] * 1e6, 0)} · γ<sub>xy</sub> = ${ML.fr(s.eps[2] * 1e6, 0)} (en millionièmes)<br>Contraintes : σ<sub>xx</sub> = <b>${ML.fr(s.s[0], 1)}</b> · σ<sub>yy</sub> = <b>${ML.fr(s.s[1], 1)}</b> · τ<sub>xy</sub> = <b>${ML.fr(s.s[2], 1)}</b> · Von Mises = <b>${ML.fr(s.vm, 1)}</b> MPa</p>`; }
      else if (e === 8) { const ec = (M.fleche - th.fleche) / th.fleche * 100, smax = Math.max(...M.sig.map(s => s.vm));
        info.innerHTML = `<h4>Bilan du calcul</h4><div class="tbl-wrap"><table class="k-table res"><thead><tr><th>Contrôle</th><th>Éléments finis</th><th>Référence</th><th>Lecture</th></tr></thead><tbody>
          <tr><th>Équilibre vertical</th><td>réactions : ${ML.fr(M.Ry, 1)} N</td><td>forces appliquées : ${ML.fr(S.F, 1)} N</td><td>${Math.abs(M.Ry - S.F) < 1e-6 * S.F ? 'respecté' : 'à vérifier'}</td></tr>
          <tr><th>Flèche en bout</th><td>${ML.fr(M.fleche, 4)} mm</td><td>théorie des poutres : ${ML.fr(th.fleche, 4)} mm</td><td>écart de ${ML.fr(ec, 1)} %</td></tr>
          <tr><th>Contrainte de Von Mises maximale</th><td>${ML.fr(smax, 1)} MPa</td><td>limite d’un acier S235 : 235 MPa</td><td>${smax < 235 ? 'domaine élastique' : 'limite dépassée'}</td></tr></tbody></table></div>`; }
      else info.replaceChildren();
      const ec = (M.fleche - th.fleche) / th.fleche * 100;
      stats(e <= 3 ? [['Nœuds', String(M.nn)], ['Éléments', String(M.els.length)], ['Degrés de liberté', String(M.nd)], ['Termes de [K]', ML.fr(M.nd * M.nd, 0), '', e === 3 ? `${ML.fr(Array.from(M.K).filter(v => v !== 0).length / (M.nd * M.nd) * 100, 1)} % non nuls` : 'à calculer']]
        : e === 4 ? [['Force totale', ML.fr(S.F, 0) + ' N'], ['Nœuds chargés', String(M.charges.length)], ['Degrés de liberté', String(M.nd)]]
          : e === 5 ? [['Degrés de liberté bloqués', String(M.nd - M.libres.length)], ['Équations à résoudre', String(M.libres.length), 'g'], ['Degrés de liberté', String(M.nd)]]
            : [['Flèche en bout', ML.fr(M.fleche, 4) + ' mm', Math.abs(ec) < 5 ? 'g' : 'o', `théorie : ${ML.fr(th.fleche, 4)} mm`], ['Écart avec la théorie', ML.fr(ec, 1) + ' %', Math.abs(ec) < 5 ? 'g' : 'o'], ['Von Mises max', ML.fr(Math.max(...M.sig.map(s => s.vm)), 1) + ' MPa'], ['Équations résolues', String(M.libres.length)]]);
    }
    const eltSous = ev => { if (!T || !M) return -1; const r = cg.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top;
      return M.els.findIndex(el_ => { const p = el_.map(T.V.P); let dedans = false; for (let i = 0, j = 3; i < 4; j = i++) if ((p[i][1] > py) !== (p[j][1] > py) && px < (p[j][0] - p[i][0]) * (py - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) dedans = !dedans; return dedans; }); };
    cg.addEventListener('pointerdown', ev => { const q = eltSous(ev); if (q >= 0 && (S.etape === 2 || S.etape === 7)) { S.sel = q; draw(); } });
    cg.addEventListener('pointermove', ev => { if (S.etape !== 7) return; const q = eltSous(ev); if (q !== survol) { survol = q; draw(); } });
    cg.addEventListener('pointerleave', () => { if (survol >= 0) { survol = -1; draw(); } });
    draw(); ML.onResize(draw);
  };
})();
