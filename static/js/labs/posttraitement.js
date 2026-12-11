/* Laboratoire : ce que fait un visualisateur post-calcul sur un triangle (warp, |u|, Von Mises, fonctions de forme). */
ML.labs.posttraitement = el => {
  const { ctrl, view } = ML.panel(el, 'Le visualisateur, pixel par pixel',
    'Faites glisser les pointes des flèches pour changer les déplacements nodaux, et la sonde (point blanc) pour lire les fonctions de forme N₀, N₁, N₂ et la valeur interpolée.');
  const nodes = [[0, 0], [1, 0], [0.5, 0.866]];
  const U = [[0, 0], [0.15, 0.5], [0.05, -0.2]];
  const tensors = [[250, 60, 20, 40, 0, 0], [150, 30, 10, 20, 0, 0], [80, 20, 5, 10, 0, 0]];
  const vmOf = t => { const [a, b, c, d, e, f] = t; return Math.sqrt(0.5 * ((a - b) ** 2 + (b - c) ** 2 + (c - a) ** 2 + 6 * (d * d + e * e + f * f))); };
  const VM = tensors.map(vmOf);
  const S = { scale: 1, field: 'mag', mode: 'gouraud', probe: [1 / 3, 1 / 3], ghost: true };
  const go = ML.scheduler(draw);
  ML.select(ctrl, 'Champ affiché', [['mag', 'Magnitude du déplacement |u|'], ['vm', 'Contrainte de Von Mises'], ['ux', 'Composante uₓ'], ['uy', 'Composante u_y']], S.field, v => { S.field = v; go(); });
  ML.slider(ctrl, { label: 'Facteur d’échelle (warp)', min: 0, max: 3, step: 0.05, value: 1, fmt: v => '×' + ML.fr(v, 2) }, v => { S.scale = v; go(); });
  ML.select(ctrl, 'Interpolation', [['gouraud', 'Fonctions de forme (Gouraud)'], ['flat', 'Valeur constante (moyenne)'], ['nearest', 'Nœud le plus proche']], S.mode, v => { S.mode = v; go(); });
  ML.check(ctrl, 'Afficher la maille non déformée', true, v => { S.ghost = v; go(); });
  ML.button(ctrl, 'Valeurs du notebook', () => { U.splice(0, 3, [0, 0], [0.15, 0.5], [0.05, -0.2]); S.probe = [1 / 3, 1 / 3]; go(); }, 'btn small ghost');
  const cv = ML.canvas(view, 0.62);
  cv.style.touchAction = 'none';
  const stats = ML.stats(view);
  let T = null;
  const field = () => S.field === 'vm' ? VM : U.map(u => S.field === 'ux' ? u[0] : S.field === 'uy' ? u[1] : Math.hypot(u[0], u[1]));
  const def = () => nodes.map((p, i) => [p[0] + U[i][0] * S.scale, p[1] + U[i][1] * S.scale]);
  const N = (r, s) => [1 - r - s, r, s];
  function draw() {
    const { x, w, h } = cv.prep();
    const D = def(), all = nodes.concat(D);
    const xmin = Math.min(...all.map(p => p[0])) - 0.25, xmax = Math.max(...all.map(p => p[0])) + 0.25, ymin = Math.min(...all.map(p => p[1])) - 0.2, ymax = Math.max(...all.map(p => p[1])) + 0.2;
    const sc = Math.min((w - 110) / (xmax - xmin), (h - 20) / (ymax - ymin)), ox = 10 + ((w - 110) - sc * (xmax - xmin)) / 2, oy = 10;
    const P = p => [ox + (p[0] - xmin) * sc, h - oy - (p[1] - ymin) * sc];
    const inv = q => [(q[0] - ox) / sc + xmin, (h - oy - q[1]) / sc + ymin];
    T = { P, inv, D };
    const F = field(), vmin = Math.min(0, ...F), vmax = Math.max(...F, 1e-9), map = S.field === 'vm' ? 'jet' : 'plasma';
    // remplissage pixel par pixel
    const a = P(D[0]), b = P(D[1]), c = P(D[2]);
    const x0 = Math.floor(Math.min(a[0], b[0], c[0])), x1 = Math.ceil(Math.max(a[0], b[0], c[0])), y0 = Math.floor(Math.min(a[1], b[1], c[1])), y1 = Math.ceil(Math.max(a[1], b[1], c[1]));
    const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(det) > 1 && x1 > x0 && y1 > y0) {
      const W = x1 - x0, H = y1 - y0, img = x.createImageData(W, H), f = ML.cmap(map), mean = (F[0] + F[1] + F[2]) / 3;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const px = x0 + i + 0.5, py = y0 + j + 0.5;
        const r = ((px - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (py - a[1])) / det, s = ((b[0] - a[0]) * (py - a[1]) - (px - a[0]) * (b[1] - a[1])) / det;
        if (r < -0.002 || s < -0.002 || r + s > 1.002) continue;
        const n = N(r, s);
        let v = S.mode === 'flat' ? mean : S.mode === 'nearest' ? F[n.indexOf(Math.max(...n))] : n[0] * F[0] + n[1] * F[1] + n[2] * F[2];
        const col = f((v - vmin) / (vmax - vmin)), k = (j * W + i) * 4;
        img.data[k] = col[0]; img.data[k + 1] = col[1]; img.data[k + 2] = col[2]; img.data[k + 3] = 255;
      }
      const d = window.devicePixelRatio || 1, tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H; tmp.getContext('2d').putImageData(img, 0, 0);
      x.drawImage(tmp, x0, y0);
      void d;
    }
    const tri = (pts, style, dash) => { x.beginPath(); pts.forEach((p, i) => { const q = P(p); i ? x.lineTo(...q) : x.moveTo(...q); }); x.closePath(); x.strokeStyle = style; x.setLineDash(dash || []); x.lineWidth = 1.5; x.stroke(); x.setLineDash([]); };
    if (S.ghost) tri(nodes, 'rgba(1,34,65,.45)', [5, 4]);
    tri(D, '#012241');
    // flèches de déplacement
    nodes.forEach((p, i) => {
      const s = P(p), e = P(D[i]);
      x.strokeStyle = '#e04b5f'; x.fillStyle = '#e04b5f'; x.lineWidth = 2; x.beginPath(); x.moveTo(...s); x.lineTo(...e); x.stroke();
      x.beginPath(); x.arc(...e, i === 0 ? 5 : 7, 0, 7); x.fill();
      x.fillStyle = '#012241'; x.font = '700 12px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText('nœud ' + i, s[0], s[1] + (i === 2 ? -12 : 18));
    });
    // sonde
    const n = N(...S.probe), pp = [0, 1].map(k => n[0] * D[0][k] + n[1] * D[1][k] + n[2] * D[2][k]), q = P(pp);
    x.fillStyle = '#fff'; x.strokeStyle = '#012241'; x.lineWidth = 2; x.beginPath(); x.arc(...q, 7, 0, 7); x.fill(); x.stroke();
    ML.colorbar(x, w - 88, 20, 14, h - 40, map, vmin, vmax, S.field === 'vm' ? 'MPa' : 'mm', v => ML.fr(v, S.field === 'vm' ? 0 : 2));
    const val = n[0] * F[0] + n[1] * F[1] + n[2] * F[2];
    stats([
      ['r, s (sonde)', `${ML.fr(S.probe[0], 2)} ; ${ML.fr(S.probe[1], 2)}`],
      ['N₀ = 1 − r − s', ML.fr(n[0], 3)], ['N₁ = r', ML.fr(n[1], 3)], ['N₂ = s', ML.fr(n[2], 3)],
      ['Valeur interpolée', ML.fr(val, S.field === 'vm' ? 1 : 3) + (S.field === 'vm' ? ' MPa' : ' mm'), 'g', 'Σ Nᵢ · valeurᵢ'],
      ['Valeurs nodales', F.map(v => ML.fr(v, S.field === 'vm' ? 0 : 2)).join(' · ')],
    ]);
  }
  let drag = null;
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => {
    const q = pos(e), D = T.D;
    let best = null, dmin = 16;
    D.forEach((p, i) => { if (i === 0) return; const s = T.P(p), d = Math.hypot(s[0] - q[0], s[1] - q[1]); if (d < dmin) { dmin = d; best = i; } });
    drag = best !== null ? best : 'probe'; cv.setPointerCapture(e.pointerId); move(e);
  });
  function move(e) {
    if (drag === null) return; const p = T.inv(pos(e));
    if (drag === 'probe') {
      const D = T.D, a = D[0], b = D[1], c = D[2], det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      let r = ((p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1])) / det, s = ((b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1])) / det;
      r = Math.max(0, r); s = Math.max(0, s); if (r + s > 1) { const t = r + s; r /= t; s /= t; } S.probe = [r, s];
    } else if (S.scale > 0) U[drag] = [(p[0] - nodes[drag][0]) / S.scale, (p[1] - nodes[drag][1]) / S.scale];
    go();
  }
  cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', () => { drag = null; });
  draw(); ML.onResize(draw);
};
