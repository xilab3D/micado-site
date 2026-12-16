/* Laboratoire : plan d'expériences, Monte-Carlo simple contre hypercube latin (LHS), sans aucun calcul EF. */
ML.labs['plan-experiences'] = el => {
  const { ctrl, view } = ML.panel(el, 'Monte-Carlo contre hypercube latin',
    'Même nombre de designs, deux façons de les placer dans le domaine. Regardez les histogrammes en marge : avec l’hypercube latin, chaque tranche de chaque paramètre reçoit exactement le même nombre de points.', 'top');
  const P = [{ k: 'L', nom: 'Longueur d’aile L', min: 50, max: 150, u: 'mm' }, { k: 'W', nom: 'Largeur W', min: 20, max: 60, u: 'mm' }, { k: 't', nom: 'Épaisseur t', min: 3, max: 10, u: 'mm' }];
  const S = { n: 50, seed: 1, proj: '0-2' };
  ML.slider(ctrl, { label: 'Nombre de designs', min: 10, max: 200, step: 5, value: S.n }, v => { S.n = v; tirer(); });
  ML.select(ctrl, 'Plan affiché', [['0-2', 'Longueur L et épaisseur t'], ['0-1', 'Longueur L et largeur W'], ['1-2', 'Largeur W et épaisseur t']], S.proj, v => { S.proj = v; draw(); });
  ML.button(ctrl, '↻ Nouveau tirage', () => { S.seed++; tirer(); });
  const two = ML.h('div', { class: 'lab-two' }); view.append(two);
  const c1 = ML.canvas(two, 1), c2 = ML.canvas(two, 1), stats = ML.stats(view), note = ML.note(view);
  let MC, LHS;
  function tirer() {
    const n = S.n, r1 = ML.rng(1000 + S.seed), r2 = ML.rng(5000 + S.seed);
    MC = Array.from({ length: n }, () => [r1(), r1(), r1()]);
    // LHS : pour chaque paramètre, une permutation des n tranches, et un point tiré dans chaque tranche
    const cols = [0, 1, 2].map(() => { const p = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(r2() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p.map(s => (s + r2()) / n); });
    LHS = Array.from({ length: n }, (_, i) => [cols[0][i], cols[1][i], cols[2][i]]);
    draw();
  }
  const vides = pts => [0, 1, 2].map(k => { const occ = new Uint8Array(pts.length); pts.forEach(p => { occ[Math.min(pts.length - 1, Math.floor(p[k] * pts.length))] = 1; }); return pts.length - occ.reduce((a, b) => a + b, 0); });
  const dmin = pts => { let m = Infinity; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) m = Math.min(m, Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1], pts[i][2] - pts[j][2])); return m; };
  /* Discrépance L2 centrée (Hickernell) : plus elle est faible, plus le plan est uniforme */
  function cd2(pts) {
    const n = pts.length; let a = 0, b = 0;
    for (let i = 0; i < n; i++) { let pr = 1; for (let k = 0; k < 3; k++) { const d = Math.abs(pts[i][k] - 0.5); pr *= 1 + 0.5 * d - 0.5 * d * d; } a += pr; }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let pr = 1; for (let k = 0; k < 3; k++) pr *= 1 + 0.5 * Math.abs(pts[i][k] - 0.5) + 0.5 * Math.abs(pts[j][k] - 0.5) - 0.5 * Math.abs(pts[i][k] - pts[j][k]); b += pr; }
    return Math.sqrt(Math.max(0, (13 / 12) ** 3 - 2 / n * a + b / (n * n)));
  }
  function panneau(cv, pts, titre, col) {
    const { x, w, h } = cv.prep(), [a, b] = S.proj.split('-').map(Number), m = { l: 52, r: 44, t: 58, b: 40 }, W = w - m.l - m.r, H = h - m.t - m.b, B = 10;
    x.fillStyle = '#012241'; x.font = '700 13px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText(titre, m.l + W / 2, 15);
    x.strokeStyle = '#e6e0d6'; x.lineWidth = 1;
    for (let i = 0; i <= B; i++) { x.beginPath(); x.moveTo(m.l + i * W / B, m.t); x.lineTo(m.l + i * W / B, m.t + H); x.moveTo(m.l, m.t + i * H / B); x.lineTo(m.l + W, m.t + i * H / B); x.stroke(); }
    x.strokeStyle = '#012241'; x.strokeRect(m.l, m.t, W, H);
    // histogrammes marginaux (10 tranches)
    const ha = new Array(B).fill(0), hb = new Array(B).fill(0); pts.forEach(p => { ha[Math.min(B - 1, Math.floor(p[a] * B))]++; hb[Math.min(B - 1, Math.floor(p[b] * B))]++; });
    const cible = pts.length / B, mx = Math.max(...ha, ...hb, cible * 1.6);
    x.fillStyle = col + '99';
    ha.forEach((c, i) => x.fillRect(m.l + i * W / B + 1, m.t - 4 - c / mx * 30, W / B - 2, c / mx * 30));
    hb.forEach((c, i) => x.fillRect(m.l + W + 4, m.t + H - (i + 1) * H / B + 1, c / mx * 30, H / B - 2));
    x.strokeStyle = '#012241'; x.setLineDash([3, 3]); x.beginPath(); x.moveTo(m.l, m.t - 4 - cible / mx * 30); x.lineTo(m.l + W, m.t - 4 - cible / mx * 30); x.moveTo(m.l + W + 4 + cible / mx * 30, m.t); x.lineTo(m.l + W + 4 + cible / mx * 30, m.t + H); x.stroke(); x.setLineDash([]);
    x.fillStyle = col; pts.forEach(p => { x.beginPath(); x.arc(m.l + p[a] * W, m.t + H - p[b] * H, pts.length > 120 ? 2.4 : 3.4, 0, 7); x.fill(); });
    x.fillStyle = '#4b5d72'; x.font = '11px "Nunito Sans", sans-serif'; x.textAlign = 'center';
    [0, 0.5, 1].forEach(t => { x.fillText(ML.fr(P[a].min + t * (P[a].max - P[a].min), P[a].max > 20 ? 0 : 1), m.l + t * W, m.t + H + 14); });
    x.textAlign = 'right'; [0, 0.5, 1].forEach(t => x.fillText(ML.fr(P[b].min + t * (P[b].max - P[b].min), P[b].max > 20 ? 0 : 1), m.l - 5, m.t + H - t * H + 4));
    x.fillStyle = '#012241'; x.font = '600 12px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText(`${P[a].nom} (${P[a].u})`, m.l + W / 2, h - 8);
    x.save(); x.translate(13, m.t + H / 2); x.rotate(-Math.PI / 2); x.fillText(`${P[b].nom} (${P[b].u})`, 0, 0); x.restore();
  }
  function draw() {
    panneau(c1, MC, 'Monte-Carlo simple', '#e04b5f'); panneau(c2, LHS, 'Hypercube latin (LHS)', '#007050');
    const n = S.n, v1 = vides(MC), d1 = dmin(MC), d2 = dmin(LHS), k1 = cd2(MC), k2 = cd2(LHS), tot = v1.reduce((a, b) => a + b, 0);
    stats([
      ['Tranches vides, Monte-Carlo', `${v1.join(' / ')}`, 'r', `sur ${n} tranches par paramètre (L / W / t)`],
      ['Tranches vides, LHS', '0 / 0 / 0', 'g', 'par construction'],
      ['Distance mini entre 2 designs', `${ML.fr(d1, 3)} / ${ML.fr(d2, 3)}`, d2 > d1 ? 'g' : 'o', 'Monte-Carlo / LHS (domaine normé)'],
      ['Discrépance (CD₂)', `${ML.fr(k1, 4)} / ${ML.fr(k2, 4)}`, k2 < k1 ? 'g' : 'o', 'Monte-Carlo / LHS, plus faible = plus uniforme'],
    ]);
    note(`Avec ${n} designs tirés au hasard, environ ${ML.fr(tot / (3 * n) * 100, 0)} % des tranches de chaque paramètre ne reçoivent aucun point (37 % en moyenne) : une partie des calculs est « gaspillée » à revisiter les mêmes valeurs. L’hypercube latin garantit que chaque valeur de L, W et t est explorée une fois. Il ne garantit pas, en revanche, un bon remplissage de l’espace à trois dimensions : d’un tirage à l’autre, la distance minimale entre deux designs varie, d’où les variantes « maximin » ou optimisées du LHS.`);
  }
  tirer(); ML.onResize(draw);
};
