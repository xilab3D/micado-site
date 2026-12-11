/* Laboratoires : éléments finis 1D (fonctions chapeaux, barre, convergence). Traduction de solve_bar du notebook. */
(() => {
  /* -d/dx(EA du/dx) = q(x), u(0)=0, EA u'(L)=F ; maillage uniforme, charge prise au milieu des éléments */
  function solveBar(L, EA, n, q, F) {
    const x = ML.linspace(0, L, n + 1), N = n + 1;
    const diag = new Float64Array(N), off = new Float64Array(N), f = new Float64Array(N);
    for (let e = 0; e < n; e++) {
      const h = x[e + 1] - x[e], k = EA / h, qe = q(0.5 * (x[e] + x[e + 1]));
      diag[e] += k; diag[e + 1] += k; off[e] -= k; // off[e] = K[e][e+1]
      f[e] += qe * h / 2; f[e + 1] += qe * h / 2;
    }
    f[N - 1] += F;
    // Dirichlet u0 = 0 : on résout le système tridiagonal sur les nœuds 1..n (algorithme de Thomas)
    const m = N - 1, a = new Float64Array(m), b = new Float64Array(m), c = new Float64Array(m), d = new Float64Array(m);
    for (let i = 0; i < m; i++) { b[i] = diag[i + 1]; d[i] = f[i + 1]; if (i > 0) a[i] = off[i]; if (i < m - 1) c[i] = off[i + 1]; }
    for (let i = 1; i < m; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
    const u = new Float64Array(N);
    u[m] = d[m - 1] / b[m - 1];
    for (let i = m - 2; i >= 0; i--) u[i + 1] = (d[i] - c[i] * u[i + 2]) / b[i];
    return { x, u: Array.from(u) };
  }
  const CAS = {
    q: { nom: 'Charge répartie q₀ = 1', L: 1, EA: 1, q: () => 1, F: 0, ex: x => x * (2 - x) / 2, y: 'u(x)' },
    F: { nom: 'Force F = 1 en bout', L: 1, EA: 1, q: () => 0, F: 1, ex: x => x, y: 'u(x)' },
    th: { nom: 'Chaleur : source s₀ sin(πx), κ = 2', L: 1, EA: 2, q: x => 50 * Math.sin(Math.PI * x), F: 0, ex: x => 50 / (2 * Math.PI ** 2) * Math.sin(Math.PI * x) + 50 / (2 * Math.PI) * x, y: 'T(x)' },
  };
  const interp = (sol, X) => { const n = sol.x.length - 1, h = sol.x[1]; const e = Math.min(n - 1, Math.floor(X / h)), t = (X - sol.x[e]) / h; return (1 - t) * sol.u[e] + t * sol.u[e + 1]; };

  ML.labs.chapeaux = el => {
    const { ctrl, view } = ML.panel(el, 'Les fonctions chapeaux', 'Choisissez le nombre d’éléments, puis survolez le graphique : la fonction chapeau de chaque nœud vaut 1 sur son nœud et 0 sur tous les autres.');
    let n = 5, hi = -1;
    ML.slider(ctrl, { label: 'Nombre d’éléments n', min: 1, max: 12, value: 5 }, v => { n = v; draw(); });
    const cv = ML.canvas(view, 0.42), note = ML.note(view);
    function draw() {
      const nodes = ML.linspace(0, 1, n + 1), X = ML.linspace(0, 1, 600);
      const series = nodes.map((xn, j) => ({ x: X, y: X.map(x => Math.max(0, 1 - Math.abs(x - xn) * n)), width: j === hi ? 4 : 2, color: hi >= 0 && j !== hi ? '#cfd6de' : ML.PAL[j % ML.PAL.length] }));
      series.push({ x: nodes, y: nodes.map(() => 1), line: false, points: true, color: '#012241' });
      cv.T = ML.plot(cv, { xlabel: 'x', ylabel: 'Nⱼ(x)', ymin: -0.1, ymax: 1.25, xmin: 0, xmax: 1, series, legend: false });
      const g = cv.getContext('2d'); g.font = '700 12px "Nunito Sans", sans-serif'; g.textAlign = 'center';
      nodes.forEach((xn, j) => { g.fillStyle = hi >= 0 && j !== hi ? '#b8c2cc' : ML.PAL[j % ML.PAL.length]; g.fillText('N' + String(j).replace(/\d/g, c => '₀₁₂₃₄₅₆₇₈₉'[c]), cv.T.px(xn), cv.T.py(1) - 9); });
      note(hi >= 0 ? `<b>N${hi}</b> vaut 1 au nœud x${hi} = ${ML.fr(nodes[hi], 2)} et 0 aux autres nœuds : u<sub>h</sub>(x${hi}) = u${hi}, l’inconnue est directement la valeur nodale.` : `${n + 1} fonctions chapeaux pour ${n} éléments. Leur somme vaut 1 partout.`);
    }
    cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(), T = cv.T, X = (e.clientX - r.left - T.m.l) / (T.w - T.m.l - T.m.r); const j = Math.round(X * n); if (j !== hi && j >= 0 && j <= n) { hi = j; draw(); } });
    cv.addEventListener('pointerleave', () => { hi = -1; draw(); });
    draw(); ML.onResize(draw);
  };

  ML.labs.barre = el => {
    const { ctrl, view } = ML.panel(el, 'Résoudre la barre (ou le mur thermique)', 'Le solveur ci-dessous est la fonction solve_bar du notebook, traduite en JavaScript : changez le cas de charge et le nombre d’éléments.');
    let cas = 'q', n = 4;
    ML.select(ctrl, 'Cas étudié', Object.entries(CAS).map(([k, c]) => [k, c.nom]), cas, v => { cas = v; draw(); });
    ML.slider(ctrl, { label: 'Nombre d’éléments n', min: 1, max: 40, value: n }, v => { n = v; draw(); });
    const two = ML.h('div', { class: 'lab-two' }); view.append(two);
    const c1 = ML.canvas(two, 0.72), c2 = ML.canvas(two, 0.72), stats = ML.stats(view), note = ML.note(view);
    function draw() {
      const C = CAS[cas], sol = solveBar(C.L, C.EA, n, C.q, C.F), X = ML.linspace(0, C.L, 300);
      ML.plot(c1, { title: 'Solution EF et solution analytique', xlabel: 'x', ylabel: C.y, legendLeft: cas !== 'th', series: [
        { x: X, y: X.map(C.ex), label: 'analytique', color: '#012241', dash: [6, 4], width: 1.6 },
        { x: sol.x, y: sol.u, label: `EF, n = ${n}`, points: n <= 40, color: '#007050' }] });
      const errN = sol.x.map((x, i) => sol.u[i] - C.ex(x)), errX = X.map(x => interp(sol, x) - C.ex(x));
      ML.plot(c2, { title: 'Erreur u_h − u_exact', xlabel: 'x', ylabel: 'erreur', series: [
        { x: X, y: errX, label: 'entre les nœuds', color: '#e04b5f', width: 1.5 },
        { x: sol.x, y: errN, label: 'aux nœuds', line: false, points: true, color: '#012241' }], hlines: [{ y: 0, color: '#999', dash: [] }] });
      const mN = Math.max(...errN.map(Math.abs)), mX = Math.max(...errX.map(Math.abs));
      stats([[cas === 'th' ? 'T(L), EF' : 'u(L), EF', ML.fr(sol.u[n], 5)], ['Valeur exacte', ML.fr(C.ex(C.L), 5)], ['Erreur max aux nœuds', ML.sci(mN), mN < 1e-9 ? 'g' : 'o'], ['Erreur max entre nœuds', ML.sci(mX), mX < 1e-3 ? 'g' : 'o'], ['Degrés de liberté', String(n)]]);
      note(cas === 'q' ? 'Aux nœuds l’erreur est <b>nulle à la précision machine</b> : propriété spéciale des EF P1 en 1D. Entre les nœuds, la solution EF est linéaire alors que l’exacte est parabolique.'
        : cas === 'F' ? 'La solution exacte est linéaire : elle appartient à l’espace d’approximation, donc les EF la retrouvent <b>exactement dès n = 1</b>.'
          : 'Même fonction, autre physique : u ↔ T, EA ↔ κ, q ↔ source. La charge est prise au milieu des éléments, d’où une petite erreur aux nœuds qui diminue avec n.');
    }
    draw(); ML.onResize(draw);
  };

  ML.labs.convergence1d = el => {
    const { ctrl, view } = ML.panel(el, 'Convergence en maillage', 'L’erreur L² est calculée pour n = 2, 4, 8… jusqu’au maximum choisi. Sur une échelle log-log, des EF linéaires donnent une pente de 2.');
    let nmax = 128, cas = 'q';
    ML.select(ctrl, 'Cas étudié', [['q', CAS.q.nom], ['th', CAS.th.nom]], cas, v => { cas = v; draw(); });
    ML.slider(ctrl, { label: 'n maximal', min: 3, max: 10, value: 7, fmt: v => String(2 ** v) }, v => { nmax = 2 ** v; draw(); });
    const cv = ML.canvas(view, 0.55), stats = ML.stats(view);
    function L2(C, n) {
      const sol = solveBar(C.L, C.EA, n, C.q, C.F); let e2 = 0;
      for (let e = 0; e < n; e++) { const a = sol.x[e], b = sol.x[e + 1], Q = 40; for (let k = 0; k < Q; k++) { const t = (k + 0.5) / Q, x = a + t * (b - a), d = (1 - t) * sol.u[e] + t * sol.u[e + 1] - C.ex(x); e2 += d * d * (b - a) / Q; } }
      return Math.sqrt(e2);
    }
    function draw() {
      const C = CAS[cas], ns = []; for (let n = 2; n <= nmax; n *= 2) ns.push(n);
      const hs = ns.map(n => C.L / n), errs = ns.map(n => L2(C, n));
      ML.plot(cv, { xlabel: 'h (taille d’élément)', ylabel: 'erreur L²', logx: true, logy: true, legendLeft: true, series: [
        { x: hs, y: errs, points: true, label: 'erreur ‖u_h − u_exact‖', color: '#007050' },
        { x: hs, y: hs.map(h => errs[0] * (h / hs[0]) ** 2), label: 'pente h² (théorique)', color: '#012241', dash: [6, 4], width: 1.5 }] });
      const p = [];
      for (let i = 1; i < ns.length; i++) p.push(Math.log(errs[i] / errs[i - 1]) / Math.log(hs[i] / hs[i - 1]));
      stats(p.map((v, i) => [`n = ${ns[i]} → ${ns[i + 1]}`, ML.fr(v, 3), Math.abs(v - 2) < 0.1 ? 'g' : 'o', 'ordre observé']));
    }
    draw(); ML.onResize(draw);
  };
})();
