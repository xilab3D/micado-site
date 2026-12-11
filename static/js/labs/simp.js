/* Laboratoires SIMP : loi de pénalisation et optimisation topologique calculée dans le navigateur.
   Même algorithme que la fonction topopt du notebook (Q4 unitaire, OC, filtre de sensibilité de Sigmund). */
(() => {
  ML.labs['simp-loi'] = el => {
    const { ctrl, view } = ML.panel(el, 'La loi SIMP', 'Déplacez la pénalisation p et la densité ρ : on voit combien de rigidité rapporte une matière « grise ».');
    let p = 3, rho = 0.5;
    ML.slider(ctrl, { label: 'Pénalisation p', min: 1, max: 6, step: 0.1, value: p, fmt: v => ML.fr(v, 1) }, v => { p = v; draw(); });
    ML.slider(ctrl, { label: 'Densité ρ', min: 0, max: 1, step: 0.01, value: rho, fmt: v => ML.fr(v, 2) }, v => { rho = v; draw(); });
    const cv = ML.canvas(view, 0.5), stats = ML.stats(view);
    function draw() {
      const R = ML.linspace(0, 1, 200);
      const T = ML.plot(cv, { xlabel: 'densité ρ', ylabel: 'E(ρ) / E₀', xmin: 0, xmax: 1, ymin: 0, ymax: 1, legendLeft: true, series: [
        { x: R, y: R, label: 'p = 1 (mélange linéaire)', color: '#b8c2cc', dash: [5, 4] },
        { x: R, y: R.map(r => r ** p), label: `p = ${ML.fr(p, 1)}`, color: '#007050', width: 3 },
        { x: [rho], y: [rho ** p], line: false, points: true, r: 6, color: '#e04b5f' }] });
      const x = cv.getContext('2d'); x.strokeStyle = '#e04b5f'; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(T.px(rho), T.py(0)); x.lineTo(T.px(rho), T.py(rho ** p)); x.lineTo(T.px(0), T.py(rho ** p)); x.stroke(); x.setLineDash([]);
      stats([['Volume consommé', ML.fr(rho * 100, 0) + ' %'], ['Rigidité obtenue', ML.fr(rho ** p * 100, 1) + ' %', rho ** p < rho * 0.5 ? 'r' : 'g'], ['Rendement rigidité / volume', ML.fr(rho > 0 ? rho ** (p - 1) : 0, 2), '', '1 = matière pleine']]);
    }
    draw(); ML.onResize(draw);
  };

  /* --- Briques EF du notebook --- */
  function KEmat(E = 1, nu = 0.3) {
    const k = [1 / 2 - nu / 6, 1 / 8 + nu / 8, -1 / 4 - nu / 12, -1 / 8 + 3 * nu / 8, -1 / 4 + nu / 12, -1 / 8 - nu / 8, nu / 6, 1 / 8 - 3 * nu / 8];
    const I = [[0, 1, 2, 3, 4, 5, 6, 7], [1, 0, 7, 6, 5, 4, 3, 2], [2, 7, 0, 5, 6, 3, 4, 1], [3, 6, 5, 0, 7, 2, 1, 4], [4, 5, 6, 7, 0, 1, 2, 3], [5, 4, 3, 2, 1, 0, 7, 6], [6, 3, 4, 1, 2, 7, 0, 5], [7, 2, 1, 4, 3, 6, 5, 0]];
    const f = E / (1 - nu * nu); return I.map(r => r.map(i => f * k[i]));
  }
  function setup(nelx, nely, rmin, bc) {
    const ndof = 2 * (nelx + 1) * (nely + 1), ne = nelx * nely, edof = new Int32Array(ne * 8);
    for (let elx = 0; elx < nelx; elx++) for (let ely = 0; ely < nely; ely++) {
      const el = elx * nely + ely, n1 = (nely + 1) * elx + ely, n2 = (nely + 1) * (elx + 1) + ely;
      edof.set([2 * n1, 2 * n1 + 1, 2 * n2, 2 * n2 + 1, 2 * n2 + 2, 2 * n2 + 3, 2 * n1 + 2, 2 * n1 + 3], el * 8);
    }
    const F = new Float64Array(ndof), fixed = new Uint8Array(ndof);
    if (bc === 'mbb') { F[1] = -1; for (let i = 0; i < 2 * (nely + 1); i += 2) fixed[i] = 1; fixed[ndof - 1] = 1; }
    else if (bc === 'cantilever') { F[ndof - 2 * Math.floor(nely / 2) - 1] = -1; for (let i = 0; i < 2 * (nely + 1); i++) fixed[i] = 1; }
    else { F[ndof - 1] = -1; for (let i = 0; i < 2 * (nely + 1); i++) fixed[i] = 1; }
    // filtre : voisins et poids
    const nb = [], Hs = new Float64Array(ne), cr = Math.ceil(rmin);
    for (let i = 0; i < nelx; i++) for (let j = 0; j < nely; j++) {
      const row = i * nely + j, list = [];
      for (let k = Math.max(i - (cr - 1), 0); k < Math.min(i + cr, nelx); k++) for (let l = Math.max(j - (cr - 1), 0); l < Math.min(j + cr, nely); l++) {
        const fac = rmin - Math.hypot(i - k, j - l); if (fac > 0) { list.push(k * nely + l, fac); Hs[row] += fac; }
      }
      nb[row] = list;
    }
    return { nelx, nely, ndof, ne, edof, F, fixed, nb, Hs, bw: 2 * nely + 5, KE: KEmat() };
  }
  /* Résolution K U = F par Cholesky en bande (stockage : ligne i, colonnes i..i+bw) */
  function solve(M, x, p, Emin = 1e-9) {
    const { ndof, ne, edof, F, fixed, bw, KE } = M, W = bw + 1, K = new Float64Array(ndof * W);
    for (let e = 0; e < ne; e++) {
      const Ee = Emin + x[e] ** p * (1 - Emin), d = edof.subarray(e * 8, e * 8 + 8);
      for (let a = 0; a < 8; a++) { const i = d[a]; if (fixed[i]) continue; for (let b = 0; b < 8; b++) { const j = d[b]; if (j < i || fixed[j]) continue; K[i * W + (j - i)] += Ee * KE[a][b]; } }
    }
    const U = new Float64Array(ndof);
    for (let i = 0; i < ndof; i++) { if (fixed[i]) K[i * W] = 1; U[i] = fixed[i] ? 0 : F[i]; }
    // factorisation LDLᵀ en bande (in place)
    for (let k = 0; k < ndof; k++) {
      const dk = K[k * W], lim = Math.min(bw, ndof - 1 - k);
      for (let a = 1; a <= lim; a++) {
        const kka = K[k * W + a]; if (kka === 0) continue; const l = kka / dk, row = (k + a) * W;
        for (let b = a; b <= lim; b++) K[row + (b - a)] -= l * K[k * W + b];
      }
    }
    for (let k = 0; k < ndof; k++) { const lim = Math.min(bw, ndof - 1 - k), dk = K[k * W]; for (let a = 1; a <= lim; a++) U[k + a] -= K[k * W + a] / dk * U[k]; }
    for (let k = 0; k < ndof; k++) U[k] /= K[k * W];
    for (let k = ndof - 1; k >= 0; k--) { const lim = Math.min(bw, ndof - 1 - k), dk = K[k * W]; let s = U[k]; for (let a = 1; a <= lim; a++) s -= K[k * W + a] / dk * U[k + a]; U[k] = s; }
    return U;
  }
  function iterate(M, x, S) {
    const { ne, edof, KE, nb, Hs, nelx, nely } = M, p = S.p, U = solve(M, x, p), ce = new Float64Array(ne), dc = new Float64Array(ne);
    let c = 0;
    for (let e = 0; e < ne; e++) {
      const d = edof.subarray(e * 8, e * 8 + 8); let s = 0;
      for (let a = 0; a < 8; a++) { let t = 0; for (let b = 0; b < 8; b++) t += KE[a][b] * U[d[b]]; s += U[d[a]] * t; }
      ce[e] = s; c += (1e-9 + x[e] ** p * (1 - 1e-9)) * s; dc[e] = -p * x[e] ** (p - 1) * (1 - 1e-9) * s;
    }
    const dcf = new Float64Array(ne);
    for (let e = 0; e < ne; e++) { const l = nb[e]; let s = 0; for (let k = 0; k < l.length; k += 2) s += l[k + 1] * x[l[k]] * dc[l[k]]; dcf[e] = s / Hs[e] / Math.max(1e-3, x[e]); }
    // critère d'optimalité, λ par dichotomie
    let l1 = 0, l2 = 1e9; const move = 0.2, xn = new Float64Array(ne);
    while ((l2 - l1) / Math.max(l1 + l2, 1e-9) > 1e-3) {
      const lm = 0.5 * (l1 + l2); let vol = 0;
      for (let e = 0; e < ne; e++) { const v = Math.max(0, Math.max(x[e] - move, Math.min(1, Math.min(x[e] + move, x[e] * Math.sqrt(Math.max(-dcf[e] / lm, 0)))))); xn[e] = v; vol += v; }
      if (vol - S.vol * nelx * nely > 0) l1 = lm; else l2 = lm;
    }
    let ch = 0; for (let e = 0; e < ne; e++) ch = Math.max(ch, Math.abs(xn[e] - x[e]));
    return { x: xn, c, change: ch };
  }

  ML.simp = { setup, iterate }; // exposé pour les tests

  ML.labs.topopt = el => {
    const { ctrl, view } = ML.panel(el, 'Optimisation topologique en direct', 'Choisissez le cas, le maillage et les paramètres, puis lancez : chaque itération (assemblage, résolution, sensibilités, filtre, mise à jour OC) est calculée dans votre navigateur.');
    const S = { bc: 'mbb', mesh: '60x20', vol: 0.5, p: 3, rmin: 1.5, mirror: true };
    ML.select(ctrl, 'Cas de chargement', [['mbb', 'Poutre MBB (demi-modèle)'], ['cantilever', 'Console, force au milieu'], ['short', 'Console courte, force en bas']], S.bc, v => { S.bc = v; if (v !== 'mbb') meshSel.value = S.mesh = v === 'cantilever' ? '80x40' : '60x30'; reset(); });
    const meshSel = ML.select(ctrl, 'Maillage', [['60x20', '60 × 20 (rapide)'], ['90x30', '90 × 30'], ['120x40', '120 × 40 (comme le notebook)'], ['60x30', '60 × 30'], ['80x40', '80 × 40']], S.mesh, v => { S.mesh = v; reset(); });
    ML.slider(ctrl, { label: 'Fraction volumique', min: 0.15, max: 0.8, step: 0.05, value: S.vol, fmt: v => ML.fr(v * 100, 0) + ' %' }, v => { S.vol = v; reset(); });
    ML.slider(ctrl, { label: 'Pénalisation p', min: 1, max: 5, step: 0.5, value: S.p, fmt: v => ML.fr(v, 1) }, v => { S.p = v; reset(); });
    ML.slider(ctrl, { label: 'Rayon de filtre rmin', min: 1.1, max: 6, step: 0.1, value: S.rmin, fmt: v => ML.fr(v, 1) }, v => { S.rmin = v; reset(); });
    ML.check(ctrl, 'Afficher la poutre complète (symétrie MBB)', true, v => { S.mirror = v; drawX(); });
    const run = ML.button(ctrl, '▶ Lancer l’optimisation', () => running ? stop() : start());
    const cv = ML.canvas(view, 0.42), ch = ML.canvas(view, 0.32), stats = ML.stats(view), note = ML.note(view);
    let M, x, hist = [], it = 0, running = false, timer;
    function reset() {
      stop(); const [nx, ny] = S.mesh.split('x').map(Number); M = setup(nx, ny, S.rmin, S.bc); x = new Float64Array(M.ne).fill(S.vol); hist = []; it = 0;
      drawX(); drawHist(); stats([['Itération', '0'], ['Compliance c', '–'], ['Volume', ML.fr(S.vol * 100, 0) + ' %'], ['Δx max', '–']]);
      note(`Maillage ${nx} × ${ny} : ${M.ndof} degrés de liberté. Appuyez sur « Lancer ».`);
    }
    function drawX() {
      const { nelx, nely } = M, mir = S.mirror && S.bc === 'mbb', cols = mir ? 2 * nelx : nelx;
      cv.ratio = Math.min(0.62, nely / cols + 0.09);
      const { x: g, w, h } = cv.prep();
      const sc = Math.min((w - 20) / cols, (h - 40) / nely), W = sc * cols, H = sc * nely, X0 = (w - W) / 2, Y0 = 22;
      ML.heat(g, X0, Y0, W, H, cols, nely, (i, j) => { const ex = mir ? (i < nelx ? nelx - 1 - i : i - nelx) : i; return x[ex * nely + (nely - 1 - j)]; }, 'gris', 0, 1, false);
      g.strokeStyle = '#012241'; g.strokeRect(X0, Y0, W, H);
      g.fillStyle = '#e04b5f'; g.font = '700 13px "Nunito Sans"'; g.textAlign = 'center';
      const fx = S.bc === 'mbb' ? (mir ? X0 + W / 2 : X0) : X0 + W, fy = S.bc === 'cantilever' ? Y0 + H / 2 : S.bc === 'short' ? Y0 + H : Y0;
      g.beginPath(); g.moveTo(fx, fy - 2); g.lineTo(fx - 6, fy - 14); g.lineTo(fx + 6, fy - 14); g.fill(); g.fillText('F', fx + 12, fy - 8);
      g.fillStyle = '#38587b'; if (S.bc === 'mbb') { [X0 + 4, X0 + W - 4].slice(mir ? 0 : 1).forEach(px => { g.beginPath(); g.moveTo(px, Y0 + H); g.lineTo(px - 7, Y0 + H + 12); g.lineTo(px + 7, Y0 + H + 12); g.fill(); }); }
      else { g.fillRect(X0 - 8, Y0, 6, H); }
    }
    function drawHist() {
      if (!hist.length) { ch.prep(); return; }
      ML.plot(ch, { xlabel: 'itération', ylabel: 'compliance', logy: true, legend: false, series: [{ x: hist.map(h => h[0]), y: hist.map(h => h[1]), color: '#007050' }] });
    }
    function step() {
      if (!running) return; const t0 = performance.now();
      const r = iterate(M, x, S); x = r.x; it++; hist.push([it, r.c, r.change]);
      drawX(); drawHist();
      let vol = 0; for (const v of x) vol += v; vol /= M.ne;
      let gris = 0; for (const v of x) if (v > 0.1 && v < 0.9) gris++;
      stats([['Itération', String(it)], ['Compliance c', ML.fr(r.c, 2)], ['Volume', ML.fr(vol * 100, 1) + ' %'], ['Δx max', ML.fr(r.change, 4), r.change < 0.01 ? 'g' : ''], ['Matière grise', ML.fr(gris / M.ne * 100, 1) + ' %', gris / M.ne < 0.1 ? 'g' : 'o', '0,1 < ρ < 0,9'], ['Temps / itération', ML.fr(performance.now() - t0, 0) + ' ms']]);
      if (r.change < 0.01 || it >= 150) { stop(); note(`<b>Convergé en ${it} itérations</b> (Δx < 0,01). ${S.p <= 1.01 ? 'Sans pénalisation, la solution reste grise : inexploitable pour la fabrication.' : S.rmin < 1.5 ? 'Petit rayon de filtre : barres fines, risque de damier.' : 'Comparez avec le notebook, puis jouez sur p, rmin et le volume.'}`); return; }
      timer = setTimeout(step, 0);
    }
    function start() { if (hist.length && (hist[hist.length - 1][2] < 0.01 || it >= 150)) reset(); running = true; run.textContent = '⏸ Pause'; note('Calcul en cours…'); step(); }
    function stop() { running = false; clearTimeout(timer); const fini = hist.length && (hist[hist.length - 1][2] < 0.01 || it >= 150); run.textContent = fini ? '↻ Relancer' : it ? '▶ Reprendre' : '▶ Lancer l’optimisation'; }
    reset(); ML.onResize(() => { drawX(); drawHist(); });
  };
})();
