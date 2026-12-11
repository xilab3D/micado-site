/* Laboratoires de la page « poutres » : fonctions de forme d'une barre, puis portique à 6 nœuds et 6 éléments poutre
   (matrices élémentaires, assemblage, conditions aux limites, résolution, efforts). */
(() => {
  /* ---------- 1. Fonctions de forme d'un élément barre ---------- */
  ML.labs['fonctions-forme'] = el => {
    const { ctrl, view } = ML.panel(el, 'Interpoler le déplacement dans une barre',
      'Imposez les déplacements u₁ et u₂ des deux nœuds, puis déplacez le point P : son déplacement est la somme des déplacements nodaux pondérés par les fonctions de forme N₁ et N₂.');
    const S = { u1: 0, u2: 1, x: 0.5 }, sl = {};
    const go = ML.scheduler(draw);
    const pre = ML.h('div', { class: 'presets' }); ctrl.append(pre);
    [['Cas 1 : u₁ = 0, u₂ = 1', 0, 1], ['Cas 2 : u₁ = −1, u₂ = 1', -1, 1], ['Translation : u₁ = u₂', 0.6, 0.6]].forEach(([n, a, b]) =>
      ML.button(pre, n, () => { S.u1 = a; S.u2 = b; S.x = 0.5; sl.u1.set(a); sl.u2.set(b); sl.x.set(0.5); go(); }, 'chip'));
    sl.u1 = ML.slider(ctrl, { label: 'Déplacement du nœud 1, u₁', min: -1, max: 1, step: 0.05, value: S.u1, fmt: v => ML.fr(v, 2) }, v => { S.u1 = v; go(); });
    sl.u2 = ML.slider(ctrl, { label: 'Déplacement du nœud 2, u₂', min: -1, max: 1, step: 0.05, value: S.u2, fmt: v => ML.fr(v, 2) }, v => { S.u2 = v; go(); });
    sl.x = ML.slider(ctrl, { label: 'Position du point P, x / L', min: 0, max: 1, step: 0.01, value: S.x, fmt: v => ML.fr(v, 2) }, v => { S.x = v; go(); });
    const c1 = ML.canvas(view, 0.34), c2 = ML.canvas(view, 0.42), stats = ML.stats(view), note = ML.note(view);
    function draw() {
      const { u1, u2, x: xi } = S, N1 = 1 - xi, N2 = xi, u = N1 * u1 + N2 * u2;
      // barre d'origine et barre déformée
      { // la barre occupe le centre du dessin ; un déplacement de 1 est représenté par 22 % de sa longueur
        c1.ratio = c1.clientWidth < 520 ? 0.62 : 0.34;
        const { x, w, h } = c1.prep(), k = 0.22, mg = Math.min(100, w * 0.1), W = w - 2 * mg, sx = v => mg + (k + v * (1 - 2 * k)) * W, d = v => v * k * W * (1 - 2 * k), y0 = h * 0.36, y1 = h * 0.76;
        const bar = (y, a, b, col, lab) => { x.strokeStyle = col; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(a, y); x.lineTo(b, y); x.stroke(); x.fillStyle = col; x.font = '600 12px "Nunito Sans", sans-serif'; x.textAlign = 'left'; x.fillText(lab, 6, y - 30); };
        bar(y0, sx(0), sx(1), '#38587b', 'Originale'); bar(y1, sx(0) + d(u1), sx(1) + d(u2), '#f0a03c', 'Déformée');
        x.setLineDash([4, 4]); x.strokeStyle = '#b8c2cc'; x.lineWidth = 1.2;
        [[0, u1], [1, u2], [xi, u]].forEach(([p, uu]) => { x.beginPath(); x.moveTo(sx(p), y0); x.lineTo(sx(p) + d(uu), y1); x.stroke(); });
        x.setLineDash([]);
        const dot = (X, Y, col, r = 7) => { x.fillStyle = '#fff'; x.strokeStyle = col; x.lineWidth = 3; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); x.stroke(); };
        dot(sx(0), y0, '#38587b'); dot(sx(1), y0, '#38587b'); dot(sx(0) + d(u1), y1, '#f0a03c'); dot(sx(1) + d(u2), y1, '#f0a03c');
        x.fillStyle = '#e04b5f'; x.beginPath(); x.arc(sx(xi), y0, 6, 0, 7); x.fill(); x.beginPath(); x.arc(sx(xi) + d(u), y1, 6, 0, 7); x.fill();
        x.fillStyle = '#012241'; x.font = '600 12px "Nunito Sans", sans-serif'; x.textAlign = 'center';
        x.fillText('nœud 1', sx(0), y0 - 14); x.fillText('nœud 2', sx(1), y0 - 14); x.fillStyle = '#e04b5f'; x.fillText('P', sx(xi), y0 - 14);
        x.fillStyle = '#012241'; x.fillText(`u₁ = ${ML.fr(u1, 2)}`, sx(0) + d(u1), y1 + 24); x.fillText(`u₂ = ${ML.fr(u2, 2)}`, sx(1) + d(u2), y1 + 24);
        x.fillStyle = '#e04b5f'; x.fillText(`u(P) = ${ML.fr(u, 3)}`, sx(xi) + d(u), y1 - 14);
      }
      const X = [0, 1];
      const T = ML.plot(c2, { xlabel: 'x / L', ylabel: 'fonctions de forme', xmin: 0, xmax: 1, ymin: 0, ymax: 1.12, series: [
        { x: X, y: [1, 0], label: 'N₁(x) = 1 − x/L', color: '#00a274', width: 3 }, { x: X, y: [0, 1], label: 'N₂(x) = x/L', color: '#e04b5f', width: 3 },
        { x: [xi, xi], y: [0, 1.12], color: '#012241', dash: [5, 4], width: 1.4 }, { x: [xi], y: [N1], line: false, points: true, r: 6, color: '#00a274' }, { x: [xi], y: [N2], line: false, points: true, r: 6, color: '#e04b5f' }] });
      void T;
      stats([['N₁(P) = 1 − x/L', ML.fr(N1, 2)], ['N₂(P) = x/L', ML.fr(N2, 2)], ['u(P) = N₁·u₁ + N₂·u₂', ML.fr(u, 3), 'g', `${ML.fr(N1, 2)} × ${ML.fr(u1, 2)} + ${ML.fr(N2, 2)} × ${ML.fr(u2, 2)}`], ['N₁ + N₂', '1', '', 'partout dans l’élément'], ['Déformation ε = (u₂ − u₁)/L', ML.fr(u2 - u1, 2), '', 'constante dans l’élément']]);
      note(Math.abs(u1 - u2) < 1e-9 ? '<b>u₁ = u₂ : translation d’ensemble.</b> Tous les points se déplacent de la même quantité et la barre ne se déforme pas (ε = 0).'
        : Math.abs(xi - 0.5) < 1e-9 ? `<b>Au milieu de la barre</b>, N₁ = N₂ = 0,5 : le déplacement interpolé est la moyenne des déplacements nodaux, u(0,5 L) = 0,5 (u₁ + u₂) = ${ML.fr(u, 2)}.`
          : 'Le déplacement varie linéairement d’un nœud à l’autre : c’est tout ce que peut représenter un élément à deux nœuds. Pour décrire une variation plus riche, il faut davantage d’éléments ou des éléments de degré supérieur.');
    }
    draw(); ML.onResize(draw);
  };

  /* ---------- 2. Portique : modèle ---------- */
  const NODES = [[0, 0], [0, 1.75], [0, 3.5], [1.75, 1.75], [2.0, 1.75], [2.5, 1.75]];
  const ELS = [{ a: 0, b: 1, s: 'hea', nom: 'poteau bas' }, { a: 1, b: 2, s: 'hea', nom: 'poteau haut' }, { a: 2, b: 3, s: 'carre', nom: 'jambe de force' }, { a: 1, b: 3, s: 'hea', nom: 'traverse' }, { a: 3, b: 4, s: 'hea', nom: 'traverse' }, { a: 4, b: 5, s: 'hea', nom: 'traverse' }];
  const DOF = ['u', 'v', 'θ'];
  function sections(P) {
    const C = P.C / 1000, t = P.t / 1000, L = P.Lh / 1000, H = P.H / 1000, tw = P.tw / 1000, tf = P.tf / 1000;
    return {
      carre: { S: C * C - (C - 2 * t) ** 2, I: P.support ? (C ** 4 - (C - t) ** 4) / 12 : (C ** 4 - (C - 2 * t) ** 4) / 12, h: C },
      hea: { S: L * H - (L - tw) * (H - 2 * tf), I: (L * H ** 3 - (L - tw) * (H - 2 * tf) ** 3) / 12, h: H },
    };
  }
  /* Matrices de rigidité d'un élément poutre 2D : locale (6×6), de passage T, globale Tᵀ k T */
  function element(e, P, sec) {
    const [x1, y1] = NODES[e.a], [x2, y2] = NODES[e.b], L = Math.hypot(x2 - x1, y2 - y1), c = (x2 - x1) / L, s = (y2 - y1) / L, E = P.E * 1e9, { S, I } = sec[e.s];
    const k1 = E * S / L, k2 = 12 * E * I / L ** 3, k3 = 6 * E * I / L ** 2, k4 = 4 * E * I / L, k5 = 2 * E * I / L;
    const k = [[k1, 0, 0, -k1, 0, 0], [0, k2, k3, 0, -k2, k3], [0, k3, k4, 0, -k3, k5], [-k1, 0, 0, k1, 0, 0], [0, -k2, -k3, 0, k2, -k3], [0, k3, k5, 0, -k3, k4]];
    const T = Array.from({ length: 6 }, () => new Array(6).fill(0));
    [0, 3].forEach(o => { T[o][o] = c; T[o][o + 1] = s; T[o + 1][o] = -s; T[o + 1][o + 1] = c; T[o + 2][o + 2] = 1; });
    const mul = (A, B) => A.map(r => B[0].map((_, j) => r.reduce((q, v, i) => q + v * B[i][j], 0))), tr = A => A[0].map((_, j) => A.map(r => r[j]));
    const K = mul(mul(tr(T), k), T), dofs = [3 * e.a, 3 * e.a + 1, 3 * e.a + 2, 3 * e.b, 3 * e.b + 1, 3 * e.b + 2];
    return { L, c, s, phi: Math.atan2(s, c) * 180 / Math.PI, k1, k2, k3, k4, k5, k, T, K, dofs, S, I };
  }
  function solve(P) {
    const sec = sections(P), els = ELS.map(e => element(e, P, sec)), n = 18, K = Array.from({ length: n }, () => new Array(n).fill(0));
    els.forEach(e => e.dofs.forEach((gi, i) => e.dofs.forEach((gj, j) => { K[gi][gj] += e.K[i][j]; })));
    const F = new Array(n).fill(0), Fm = P.masse * 9.81; F[13] = -Fm; F[16] = -Fm; // charges verticales aux nœuds 5 et 6
    const fixed = P.liaison === 'rotule' ? [0, 1, 6, 7] : [0, 1, 2, 6, 7, 8], free = [...Array(n).keys()].filter(i => !fixed.includes(i));
    // élimination de Gauss avec pivot partiel sur le système réduit
    const A = free.map(i => free.map(j => K[i][j])), b = free.map(i => F[i]), m = free.length;
    for (let c = 0; c < m; c++) {
      let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
      for (let r = c + 1; r < m; r++) { const f = A[r][c] / A[c][c]; if (!f) continue; for (let q = c; q < m; q++) A[r][q] -= f * A[c][q]; b[r] -= f * b[c]; }
    }
    const xs = new Array(m).fill(0);
    for (let r = m - 1; r >= 0; r--) { let s = b[r]; for (let q = r + 1; q < m; q++) s -= A[r][q] * xs[q]; xs[r] = s / A[r][r]; }
    const U = new Array(n).fill(0); free.forEach((g, i) => { U[g] = xs[i]; });
    const R = K.map((row, i) => row.reduce((s, v, j) => s + v * U[j], 0) - F[i]);
    // efforts aux extrémités de chaque élément, dans son repère local
    els.forEach((e, q) => {
      const d = e.dofs.map(g => U[g]), dl = e.T.map(r => r.reduce((s, v, i) => s + v * d[i], 0)), f = e.k.map(r => r.reduce((s, v, i) => s + v * dl[i], 0)), h = sec[ELS[q].s].h;
      e.dl = dl; e.N = f[3]; e.M1 = -f[2]; e.M2 = f[5]; e.V = f[1]; e.sig = Math.abs(e.N) / e.S + Math.max(Math.abs(e.M1), Math.abs(e.M2)) * (h / 2) / e.I;
    });
    return { sec, els, K, F, U, R, fixed, free, Fm };
  }
  ML.portique = { solve }; // exposé pour les tests

  const DEF = { masse: 700, E: 210, C: 150, t: 10, Lh: 150, H: 150, tw: 8, tf: 10, support: false, liaison: 'encastre', amp: 150, sel: 2 };
  ML.labs.portique = el => {
    const { ctrl, view } = ML.panel(el, 'Le portique, de la matrice élémentaire à la déformée',
      'Modifiez les charges, le matériau et les sections : les six matrices élémentaires, la matrice globale 18 × 18, les déplacements, les réactions et la déformée sont recalculés à chaque changement. Cliquez sur un élément (ou sur son numéro) pour voir sa matrice et sa place dans l’assemblage. Le mode exercice est coché : la solution se dévoile étape par étape. Décochez-le pour tout afficher d’un coup.', 'top');
    const P = { ...DEF }, sl = {}, NE = 4; let exo = true, etape = 0; // le mode exercice est actif à l'ouverture de la page
    const go = ML.scheduler(draw);
    const titre = t => ctrl.append(ML.h('div', { class: 'lab-group' }, t));
    const add = (k, o) => { sl[k] = ML.slider(ctrl, { ...o, value: P[k] }, v => { P[k] = v; go(); }); };
    titre('Chargement et matériau');
    add('masse', { label: 'Masse suspendue aux nœuds 5 et 6', min: 0, max: 2000, step: 50, unit: 'kg' });
    add('E', { label: 'Module d’Young E', min: 70, max: 210, step: 5, unit: 'GPa' });
    const liaison = ML.select(ctrl, 'Liaisons aux nœuds 1 et 3', [['encastre', 'Encastrements (exercice)'], ['rotule', 'Articulations']], P.liaison, v => { P.liaison = v; go(); });
    titre('Jambe de force : tube carré');
    add('C', { label: 'Côté C', min: 60, max: 250, step: 5, unit: 'mm' }); add('t', { label: 'Épaisseur t', min: 3, max: 25, step: 1, unit: 'mm' });
    const support = ML.select(ctrl, 'Inertie du tube carré', [['exact', 'Formule exacte : C − 2t'], ['support', 'Formule du fichier Excel : C − t']], 'exact', v => { P.support = v === 'support'; go(); });
    titre('Poteau et traverse : profilé HEA');
    add('Lh', { label: 'Largeur L', min: 80, max: 300, step: 5, unit: 'mm' }); add('H', { label: 'Hauteur H', min: 80, max: 300, step: 5, unit: 'mm' });
    add('tw', { label: 'Âme t_w', min: 4, max: 20, step: 1, unit: 'mm' }); add('tf', { label: 'Semelles t_f', min: 5, max: 30, step: 1, unit: 'mm' });
    titre('Affichage');
    add('amp', { label: 'Amplification de la déformée', min: 0, max: 500, step: 10, fmt: v => '×' + v });
    ML.check(ctrl, 'Mode exercice : dévoiler la solution étape par étape', true, v => { exo = v; etape = v ? 0 : NE; draw(); });
    ML.button(ctrl, 'Valeurs de l’exercice', () => { Object.assign(P, DEF, { sel: P.sel }); Object.keys(sl).forEach(k => sl[k].set(P[k])); liaison.value = 'encastre'; support.value = 'exact'; go(); }, 'btn small ghost');

    const cs = ML.canvas(view, 0.6), chips = ML.h('div', { class: 'presets' }); view.append(chips);
    ELS.forEach((e, i) => ML.button(chips, `Élément ${i + 1}`, () => { P.sel = i; draw(); }, 'chip'));
    const nav = ML.h('div', { class: 'presets etapes' }); view.append(nav);
    const NUM = '①②③④', suivante = () => { etape = Math.min(NE, etape + 1); draw(); };
    const btnSuiv = ML.button(nav, '', suivante, 'btn small');
    ML.button(nav, 'Tout afficher', () => { etape = NE; draw(); }, 'btn small ghost');
    ML.button(nav, 'Tout masquer', () => { etape = 0; draw(); }, 'btn small ghost');
    // une étape masquée affiche un rappel ; la prochaine à dévoiler porte aussi son bouton
    const masque = (i, html) => etape >= i ? html : `<p class="lab-legend cache">Étape ${NUM[i - 1]} masquée : cherchez d’abord par vous-même, puis dévoilez-la.${i === etape + 1 ? ` <button type="button" class="btn small" data-devoiler>Dévoiler l’étape ${NUM[i - 1]} →</button>` : ''}</p>`;
    view.addEventListener('click', ev => { if (ev.target.closest('[data-devoiler]')) suivante(); });
    const elBox = ML.h('div', { class: 'lab-block' }), kBox = ML.h('div', { class: 'lab-block' }), kMasque = ML.h('div'), kIn = ML.h('div'), resBox = ML.h('div', { class: 'lab-block' });
    kBox.append(kMasque, kIn); view.append(elBox, kBox);
    const ck = ML.canvas(kIn, 0.52), kNote = ML.note(kIn); view.append(resBox);
    const stats = ML.stats(view), note = ML.note(view);
    cs.style.touchAction = 'none'; cs.style.cursor = 'pointer';
    let M = null, G = null, KG = null;

    const num = v => Math.abs(v) < 1e-6 ? '0' : ML.sci(v);
    function draw() {
      // garde-fous géométriques des sections
      P.t = Math.min(P.t, Math.floor(P.C / 2) - 1); P.tf = Math.min(P.tf, Math.floor(P.H / 2) - 1); P.tw = Math.min(P.tw, P.Lh - 1);
      M = solve(P); const { els, U, R, sec } = M, e = els[P.sel];
      [...chips.children].forEach((b, i) => b.setAttribute('aria-pressed', i === P.sel));
      nav.style.display = exo ? '' : 'none'; btnSuiv.disabled = etape >= NE; btnSuiv.textContent = etape >= NE ? 'Toutes les étapes sont affichées' : `Dévoiler l’étape ${NUM[etape]} →`;
      const amp = etape >= 3 ? P.amp : 0; // la déformée n'est dessinée qu'une fois les déplacements dévoilés

      /* --- structure : initiale et déformée --- */
      { const etroit = cs.clientWidth < 520; cs.ratio = etroit ? 1.25 : 0.6;
        const { x, w, h } = cs.prep(), sc = Math.min((w - (etroit ? 110 : 150)) / 3.3, (h - 70) / 3.9), ox = etroit ? 40 : Math.max(96, (w - 2.5 * sc) / 2 - 10), oy = h - 44, X = p => [ox + p[0] * sc, oy - p[1] * sc];
        G = { X, sc };
        x.lineCap = 'round';
        ELS.forEach((el_, i) => { x.strokeStyle = i === P.sel ? 'rgba(254,191,204,.9)' : '#d8dee5'; x.lineWidth = i === P.sel ? 12 : 6; x.beginPath(); x.moveTo(...X(NODES[el_.a])); x.lineTo(...X(NODES[el_.b])); x.stroke(); });
        // déformée : interpolation d'Hermite dans chaque élément
        els.forEach((q, i) => {
          const a = NODES[ELS[i].a], d = q.dl, L = q.L; x.strokeStyle = ELS[i].s === 'carre' ? '#007050' : '#012241'; x.lineWidth = 3; x.beginPath();
          for (let s = 0; s <= 24; s++) { const xi = s / 24, ul = (1 - xi) * d[0] + xi * d[3], vl = (1 - 3 * xi * xi + 2 * xi ** 3) * d[1] + L * (xi - 2 * xi * xi + xi ** 3) * d[2] + (3 * xi * xi - 2 * xi ** 3) * d[4] + L * (-xi * xi + xi ** 3) * d[5];
            const p = X([a[0] + xi * L * q.c + (ul * q.c - vl * q.s) * amp, a[1] + xi * L * q.s + (ul * q.s + vl * q.c) * amp]); s ? x.lineTo(...p) : x.moveTo(...p); }
          x.stroke();
        });
        // appuis
        [0, 2].forEach(n => { const p = X(NODES[n]); x.fillStyle = '#38587b'; if (P.liaison === 'rotule') { x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(p[0] - 13, p[1] + (n ? -20 : 20)); x.lineTo(p[0] + 13, p[1] + (n ? -20 : 20)); x.fill(); } else x.fillRect(p[0] - 22, p[1] + (n ? -12 : 4), 44, 8); });
        // charges
        [4, 5].forEach(n => { const p = X([NODES[n][0] + U[3 * n] * amp, NODES[n][1] + U[3 * n + 1] * amp]); if (!P.masse) return; x.strokeStyle = x.fillStyle = '#e04b5f'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(p[0], p[1] - 46); x.lineTo(p[0], p[1] - 12); x.stroke(); x.beginPath(); x.moveTo(p[0], p[1] - 8); x.lineTo(p[0] - 6, p[1] - 19); x.lineTo(p[0] + 6, p[1] - 19); x.fill(); });
        if (P.masse) { const p = X(NODES[5]); x.fillStyle = '#e04b5f'; x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'left'; x.fillText(`2 × ${ML.fr(M.Fm, 0)} N`, p[0] + 10, p[1] - 44); }
        // nœuds et numéros
        NODES.forEach((nd, n) => { const p0 = X(nd), p = X([nd[0] + U[3 * n] * amp, nd[1] + U[3 * n + 1] * amp]);
          x.fillStyle = '#fff'; x.strokeStyle = '#b8c2cc'; x.lineWidth = 2; x.beginPath(); x.arc(...p0, 4, 0, 7); x.fill(); x.stroke();
          x.strokeStyle = '#e04b5f'; x.lineWidth = 2.5; x.beginPath(); x.arc(...p, 6, 0, 7); x.fill(); x.stroke();
          x.fillStyle = '#012241'; x.font = '700 13px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText(String(n + 1), p0[0] + (nd[0] === 0 ? -16 : 0), p0[1] + (nd[0] === 0 ? 5 : 24)); });
        ELS.forEach((el_, i) => { const a = X(NODES[el_.a]), b = X(NODES[el_.b]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, off = el_.s === 'carre' ? [14, -10] : NODES[el_.a][0] === NODES[el_.b][0] ? [16, 0] : [0, -13];
          x.fillStyle = i === P.sel ? '#e04b5f' : '#4b5d72'; x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText(`(${i + 1})`, mx + off[0], my + off[1] + 4); });
        x.textAlign = 'left'; x.font = '12px "Nunito Sans", sans-serif'; x.fillStyle = '#4b5d72';
        x.fillText('gris : structure initiale', 10, 16); x.fillStyle = '#012241'; x.fillText(etape >= 3 ? `trait plein : déformée ×${P.amp}` : 'déformée masquée jusqu’à l’étape ③', 10, 32); x.fillStyle = '#007050'; x.fillText('vert : tube carré', 10, 48);
      }

      /* --- matrice de l'élément sélectionné --- */
      const lab = e.dofs.map(g => `${DOF[g % 3]}<sub>${Math.floor(g / 3) + 1}</sub>`);
      elBox.innerHTML = `<h4>① Élément ${P.sel + 1} (${ELS[P.sel].nom}) : nœuds ${ELS[P.sel].a + 1} → ${ELS[P.sel].b + 1}, ${ELS[P.sel].s === 'carre' ? 'tube carré' : 'HEA'}</h4>
        <p class="lab-legend">L = ${ML.fr(e.L, 3)} m · φ = ${ML.fr(e.phi, 0)}° · S = ${ML.sci(e.S)} m² · I = ${ML.sci(e.I)} m⁴</p>` + masque(1, `<p class="lab-legend">k₁ = ES/L = ${ML.sci(e.k1)} · k₂ = 12EI/L³ = ${ML.sci(e.k2)} · k₃ = 6EI/L² = ${ML.sci(e.k3)} · k₄ = 4EI/L = ${ML.sci(e.k4)} · k₅ = 2EI/L = ${ML.sci(e.k5)}</p>
        <div class="tbl-wrap"><table class="k-table"><thead><tr><th></th>${lab.map(l => `<th>${l}</th>`).join('')}</tr></thead><tbody>
        ${e.K.map((r, i) => `<tr><th>${lab[i]}</th>${r.map(v => `<td${Math.abs(v) < 1e-6 ? ' class="z"' : ''}>${num(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="lab-legend">Matrice de rigidité de l’élément dans le repère global (N/m, N et N·m) : K<sub>e</sub> = Tᵀ · k · T.</p>`);

      /* --- matrice globale --- */
      const k2 = etape >= 2; kIn.style.display = k2 ? '' : 'none';
      kMasque.innerHTML = k2 ? '' : '<h4>② Assemblage : matrice de rigidité globale K (18 × 18)</h4>' + masque(2, '');
      if (k2) { const etroit = ck.clientWidth < 520; ck.ratio = etroit ? 1.3 : 0.52;
        const { x, w, h } = ck.prep(), n = 18, m = { l: 30, t: 44 }, cell = etroit ? (w - m.l - 4) / n : Math.min((w - m.l - 150) / n, (h - m.t - 8) / n), f = ML.cmap('viridis');
        let lo = Infinity, hi = -Infinity; M.K.forEach(r => r.forEach(v => { if (Math.abs(v) > 1e-6) { const q = Math.log10(Math.abs(v)); lo = Math.min(lo, q); hi = Math.max(hi, q); } }));
        x.fillStyle = '#012241'; x.font = '700 13px "Nunito Sans", sans-serif'; x.textAlign = 'left'; x.fillText(etroit ? '② Matrice de rigidité globale K' : '② Assemblage : matrice de rigidité globale K (18 × 18)', 0, 14);
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
          const v = M.K[i][j], X0 = m.l + j * cell, Y0 = m.t + i * cell;
          x.fillStyle = Math.abs(v) < 1e-6 ? '#f4f1ea' : ML.css(f((Math.log10(Math.abs(v)) - lo) / (hi - lo || 1))); x.fillRect(X0 + 0.5, Y0 + 0.5, cell - 1, cell - 1);
          if (M.fixed.includes(i) || M.fixed.includes(j)) { x.fillStyle = 'rgba(255,255,255,.72)'; x.fillRect(X0 + 0.5, Y0 + 0.5, cell - 1, cell - 1); }
        }
        // bloc de l'élément sélectionné
        x.strokeStyle = '#e04b5f'; x.lineWidth = 2.2;
        [[e.dofs[0], e.dofs[0]], [e.dofs[0], e.dofs[3]], [e.dofs[3], e.dofs[0]], [e.dofs[3], e.dofs[3]]].forEach(([i, j]) => x.strokeRect(m.l + j * cell, m.t + i * cell, 3 * cell, 3 * cell));
        x.font = `${Math.max(8, Math.min(11, cell * 0.5))}px "Nunito Sans", sans-serif`; x.textAlign = 'center';
        for (let k = 0; k < n; k++) { const t = DOF[k % 3] + (Math.floor(k / 3) + 1); x.fillStyle = M.fixed.includes(k) ? '#b8c2cc' : '#012241'; x.fillText(t, m.l + (k + 0.5) * cell, m.t - 5); x.textAlign = 'right'; x.fillText(t, m.l - 4, m.t + (k + 0.5) * cell + 3); x.textAlign = 'center'; }
        const lx = etroit ? m.l : m.l + n * cell + 18, ly = etroit ? n * cell + 10 : 0; x.textAlign = 'left'; x.font = '12px "Nunito Sans", sans-serif';
        x.strokeStyle = '#e04b5f'; x.strokeRect(lx, ly + m.t + 2, 14, 14); x.fillStyle = '#012241'; x.fillText(`élément ${P.sel + 1}`, lx + 22, ly + m.t + 13);
        x.fillStyle = '#f4f1ea'; x.fillRect(lx, ly + m.t + 26, 14, 14); x.strokeStyle = '#d8dee5'; x.lineWidth = 1; x.strokeRect(lx, ly + m.t + 26, 14, 14); x.fillStyle = '#012241'; x.fillText('terme nul', lx + 22, ly + m.t + 37);
        x.fillStyle = ML.css(f(0.5)); x.fillRect(lx, ly + m.t + 50, 14, 14); x.fillStyle = 'rgba(255,255,255,.72)'; x.fillRect(lx, ly + m.t + 50, 14, 14); x.fillStyle = '#012241'; x.fillText('ddl bloqué', lx + 22, ly + m.t + 61);
        if (etroit) ML.colorbar(x, lx + 150, ly + m.t + 2, 12, 62, 'viridis', lo, hi, '', v => '10' + String(Math.round(v)).replace(/\d/g, c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]));
        else ML.colorbar(x, lx, m.t + 84, 12, Math.max(60, n * cell - 96), 'viridis', lo, hi, '', v => '10' + String(Math.round(v)).replace(/\d/g, c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]));
        KG = { m, cell, n };
      }
      kNote(`Chaque élément ajoute sa matrice 6 × 6 aux lignes et colonnes de ses deux nœuds (cadres rouges). Les ${M.fixed.length} degrés de liberté bloqués (estompés) sont supprimés : il reste un système de <b>${M.free.length} équations</b> à ${M.free.length} inconnues. Survolez une case pour lire sa valeur.`);

      /* --- résultats --- */
      const mm = v => ML.fr(Math.abs(v) < 5e-7 ? 0 : v * 1000, 3), kN = v => ML.fr(Math.abs(v) < 5 ? 0 : v / 1000, 2);
      resBox.innerHTML = `<div class="lab-two">
        <div><h4>③ Résolution : déplacements des nœuds</h4>` + masque(3, `<div class="tbl-wrap"><table class="k-table res"><thead><tr><th>Nœud</th><th>u (mm)</th><th>v (mm)</th><th>θ (mrad)</th></tr></thead><tbody>
        ${NODES.map((_, n) => `<tr><th>${n + 1}</th><td>${mm(U[3 * n])}</td><td>${mm(U[3 * n + 1])}</td><td>${mm(U[3 * n + 2])}</td></tr>`).join('')}</tbody></table></div>`) + `</div>
        <div><h4>④ Réactions, efforts et contraintes</h4>` + masque(4, `<div class="tbl-wrap"><table class="k-table res"><thead><tr><th>Élément</th><th>N (kN)</th><th>M début (kN·m)</th><th>M fin (kN·m)</th><th>σ max (MPa)</th></tr></thead><tbody>
        ${els.map((q, i) => `<tr${i === P.sel ? ' class="on"' : ''}><th>${i + 1}</th><td>${kN(q.N)}</td><td>${kN(q.M1)}</td><td>${kN(q.M2)}</td><td>${ML.fr(q.sig / 1e6, 1)}</td></tr>`).join('')}</tbody></table></div>`) + `</div></div>` + (etape < 4 ? '' : `
        <p class="lab-legend">Réactions : nœud 1, R<sub>x</sub> = ${kN(R[0])} kN, R<sub>y</sub> = ${kN(R[1])} kN${P.liaison === 'rotule' ? '' : `, M = ${kN(R[2])} kN·m`} · nœud 3, R<sub>x</sub> = ${kN(R[6])} kN, R<sub>y</sub> = ${kN(R[7])} kN${P.liaison === 'rotule' ? '' : `, M = ${kN(R[8])} kN·m`}. N > 0 : traction. σ max = |N|/S + |M|·(h/2)/I.</p>`);
      const smax = Math.max(...els.map(q => q.sig)) / 1e6, imax = els.findIndex(q => q.sig / 1e6 === smax), ref = !P.support ? null : true;
      const defaut = ['masse', 'E', 'C', 't', 'Lh', 'H', 'tw', 'tf'].every(k => P[k] === DEF[k]) && P.liaison === 'encastre';
      const q3 = etape >= 3, q4 = etape >= 4, cache = l => [l, '?'];
      stats([q3 ? ['Flèche au nœud 6', ML.fr(U[16] * 1000, 2) + ' mm', Math.abs(U[16]) < 2.5 / 250 ? 'g' : 'o', `portée / ${ML.fr(2.5 / Math.abs(U[16] || 1e-12), 0)}`] : cache('Flèche au nœud 6'), q3 ? ['Rotation au nœud 6', ML.fr(U[17] * 1000, 2) + ' mrad'] : cache('Rotation au nœud 6'),
        q4 ? ['Effort dans la jambe de force', kN(els[2].N) + ' kN', '', els[2].N > 0 ? 'traction' : 'compression'] : cache('Effort dans la jambe de force'), q4 ? ['Contrainte max', ML.fr(smax, 1) + ' MPa', smax < 235 ? 'g' : 'r', `élément ${imax + 1} · S235 : 235 MPa`] : cache('Contrainte max'),
        q4 ? ['Équilibre vertical', `${kN(R[1] + R[7])} kN`, 'g', `= 2 × ${kN(M.Fm)} kN appliqués`] : cache('Équilibre vertical')]);
      void ref; void sec;
      note(etape < NE ? 'Mode exercice : écrivez les matrices des six éléments, assemblez la matrice 18 × 18, supprimez les degrés de liberté bloqués, puis résolvez. Dévoilez chaque étape pour vérifier.'
        : defaut ? (P.support ? '<b>Valeurs du fichier Excel de la formation retrouvées</b> : v₆ = −2,72 mm et θ₆ = −2,23 mrad, avec l’inertie du tube carré calculée en (C − t)⁴.' : 'Données de l’exercice, avec l’inertie exacte du tube carré, I = [C⁴ − (C − 2t)⁴]/12 : v₆ = −2,56 mm. Le fichier Excel de la formation utilise (C − t)⁴ et obtient −2,72 mm : choisissez « Formule du fichier Excel » pour retrouver ses valeurs.')
        : P.liaison === 'rotule' ? 'Avec des articulations, les rotations θ₁ et θ₃ deviennent des inconnues (14 équations) : le poteau n’est plus tenu en rotation à ses extrémités et la flèche augmente nettement.'
          : 'La jambe de force travaille surtout en traction et soulage la traverse : essayez de réduire sa section pour voir la flèche et le moment dans la traverse augmenter.');
    }
    // sélection d'un élément au clic sur la structure
    cs.addEventListener('pointerdown', ev => {
      if (!G) return; const r = cs.getBoundingClientRect(), p = [ev.clientX - r.left, ev.clientY - r.top]; let best = -1, dm = 18;
      ELS.forEach((e, i) => { const a = G.X(NODES[e.a]), b = G.X(NODES[e.b]), L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)), d = Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1])); if (d < dm) { dm = d; best = i; } });
      if (best >= 0) { P.sel = best; draw(); }
    });
    ck.addEventListener('pointermove', ev => {
      if (!KG || !M) return; const r = ck.getBoundingClientRect(), j = Math.floor((ev.clientX - r.left - KG.m.l) / KG.cell), i = Math.floor((ev.clientY - r.top - KG.m.t) / KG.cell);
      if (i < 0 || j < 0 || i >= 18 || j >= 18) return;
      const nm = k => `${DOF[k % 3]}<sub>${Math.floor(k / 3) + 1}</sub>`, parts = M.els.map((e, q) => { const a = e.dofs.indexOf(i), b = e.dofs.indexOf(j); return a >= 0 && b >= 0 && Math.abs(e.K[a][b]) > 1e-6 ? `élément ${q + 1} : ${num(e.K[a][b])}` : null; }).filter(Boolean);
      kNote(`K[${nm(i)}, ${nm(j)}] = <b>${num(M.K[i][j])}</b>${parts.length ? ' = somme de ' + parts.join(' ; ') : ' (aucun élément ne relie ces deux degrés de liberté)'}${M.fixed.includes(i) || M.fixed.includes(j) ? ' · ligne ou colonne supprimée (ddl bloqué)' : ''}`);
    });
    draw(); ML.onResize(draw);
  };
})();
