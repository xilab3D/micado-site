/* Notebook interactif « Qualité d'un maillage » : traduction JS des fonctions Python du notebook. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const COL = { g: '#00a274', o: '#f0a03c', r: '#e04b5f' };
  const fr = (x, d = 2) => Number.isFinite(x) ? x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '∞';

  /* triangle_metrics(P) du notebook : (AR, angle min, skewness, aire, angles) */
  function metrics(P) {
    const d = (i, j) => Math.hypot(P[j][0] - P[i][0], P[j][1] - P[i][1]);
    const a = d(0, 1), b = d(1, 2), c = d(2, 0);
    const cl = v => Math.min(1, Math.max(-1, v));
    const deg = v => Math.acos(cl(v)) * 180 / Math.PI;
    const A = deg((b * b + c * c - a * a) / (2 * b * c));
    const B = deg((a * a + c * c - b * b) / (2 * a * c));
    const C = deg((a * a + b * b - c * c) / (2 * a * b));
    const ang = [A, B, C].map(x => Number.isFinite(x) ? x : 0);
    const area = 0.5 * Math.abs((P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]));
    const L = [a, b, c];
    const ar = Math.max(...L) / Math.min(...L);
    const skew = Math.max((Math.max(...ang) - 60) / 120, (60 - Math.min(...ang)) / 60);
    return { ar, amin: Math.min(...ang), skew, area, ang, L };
  }
  /* Classes du tableau « Conseils pratiques » */
  const cls = {
    ar: v => v < 3 ? 'g' : v <= 5 ? 'o' : 'r',
    amin: v => v > 30 ? 'g' : v >= 20 ? 'o' : 'r',
    skew: v => v < 0.5 ? 'g' : v <= 0.85 ? 'o' : 'r',
  };
  /* Couleur globale du notebook (galerie) : selon la skewness */
  const skewCol = s => s < 0.5 ? 'g' : s < 0.85 ? 'o' : 'r';

  /* ---------- 3. Triangle interactif ---------- */
  const svg = $('#tri-svg');
  if (svg) {
    const NS = 'http://www.w3.org/2000/svg';
    const el = (t, a, p = svg) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
    const presets = {
      'équilatéral': [[0, 0], [1, 0], [0.5, Math.sqrt(3) / 2]],
      'isocèle correct': [[0, 0], [1, 0], [0.5, 0.5]],
      'étiré': [[0, 0], [1, 0], [0.5, 0.1]],
      'aigu': [[0, 0], [1, 0], [0.95, 0.3]],
      'quasi dégénéré': [[0, 0], [1, 0], [0.5, 0.02]],
    };
    const reading = {
      'équilatéral': "Le triangle de référence : tout vaut le mieux possible (AR = 1, angle min = 60°, skew = 0).",
      'isocèle correct': "Encore très bon : un peu d'allongement mais aucun angle critique.",
      'étiré': "Dès qu'on étire, l'AR monte, l'angle min descend et la skewness explose.",
      'aigu': "Piégeur : visuellement « normal », mais un angle faible peut être très problématique.",
      'quasi dégénéré': "Le pire : il tend vers un segment, son aire devient minuscule, le calcul échouera ou donnera n'importe quoi.",
    };
    let P = presets['équilatéral'].map(p => p.slice());
    const box = $('#tri-presets');
    Object.keys(presets).forEach(name => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = name;
      b.addEventListener('click', () => { P = presets[name].map(p => p.slice()); draw(name); });
      box.appendChild(b);
    });
    // grille
    const g = el('g', { class: 'grid' });
    for (let i = 0; i <= 10; i++) { const v = i / 10; el('line', { x1: v, y1: 0.1, x2: v, y2: -1, }, g); el('line', { x1: -0.1, y1: -v, x2: 1.1, y2: -v }, g); }
    const poly = el('polygon', { class: 'tri' });
    const arcs = el('g', {}), labels = el('g', {});
    const handles = [0, 1, 2].map(i => el('circle', { r: 0.035, class: 'h', 'data-i': i, tabindex: 0 }));
    const toSvg = p => [p[0], -p[1]];

    function arc(i) {
      const p = P[i], q = P[(i + 1) % 3], r = P[(i + 2) % 3];
      const a1 = Math.atan2(q[1] - p[1], q[0] - p[0]), a2 = Math.atan2(r[1] - p[1], r[0] - p[0]);
      let da = a2 - a1; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      const R = 0.09, s = toSvg([p[0] + R * Math.cos(a1), p[1] + R * Math.sin(a1)]), e = toSvg([p[0] + R * Math.cos(a1 + da), p[1] + R * Math.sin(a1 + da)]);
      const m = a1 + da / 2, t = toSvg([p[0] + 0.17 * Math.cos(m), p[1] + 0.17 * Math.sin(m)]);
      return { d: `M${s[0]},${s[1]} A${R},${R} 0 0 ${da > 0 ? 0 : 1} ${e[0]},${e[1]}`, t };
    }
    function draw(name) {
      const m = metrics(P), c = skewCol(m.skew);
      poly.setAttribute('points', P.map(p => toSvg(p).join(',')).join(' '));
      poly.setAttribute('fill', COL[c]); poly.setAttribute('fill-opacity', 0.45);
      handles.forEach((h, i) => { const s = toSvg(P[i]); h.setAttribute('cx', s[0]); h.setAttribute('cy', s[1]); });
      arcs.innerHTML = ''; labels.innerHTML = '';
      // angles internes : m.ang = [A opposé à a=P0P1 → sommet P2, B opposé à b=P1P2 → P0, C opposé à c=P2P0 → P1]
      const angAt = [m.ang[1], m.ang[2], m.ang[0]];
      [0, 1, 2].forEach(i => {
        const a = arc(i), crit = angAt[i] < 20;
        el('path', { d: a.d, class: 'arc' + (crit ? ' crit' : '') }, arcs);
        const t = el('text', { x: a.t[0], y: a.t[1] + 0.015, class: 'ang' + (crit ? ' crit' : '') }, labels);
        t.textContent = Math.round(angAt[i]) + '°';
      });
      const card = (k, label, val, sub) => `<div class="mcard ${cls[k] ? cls[k](val) : ''}"><span>${label}</span><b>${k === 'amin' ? fr(val, 1) + '°' : fr(val, 2)}</b><small>${sub}</small></div>`;
      $('#tri-metrics').innerHTML =
        card('ar', 'Aspect ratio', m.ar, 'bon &lt; 3 · critique &gt; 5') +
        card('amin', 'Angle minimum', m.amin, 'bon &gt; 30° · critique &lt; 20°') +
        card('skew', 'Skewness', m.skew, 'bon &lt; 0,5 · critique &gt; 0,85') +
        `<div class="mcard"><span>Aire</span><b>${fr(m.area, 3)}</b><small>équilatéral de côté 1 : 0,433</small></div>`;
      const verdict = { g: 'Bon élément', o: 'Élément limite', r: 'Élément critique' }[c];
      $('#tri-reading').innerHTML = `<b>${verdict}.</b> ` + (name && reading[name] ? reading[name] : "Une analyse visuelle ne suffit pas : il faut regarder les métriques géométriques.");
      $$('.chip', box).forEach(b => b.setAttribute('aria-pressed', b.textContent === name));
    }
    // glisser-déposer
    let drag = -1;
    const pt = e => { const r = svg.getScreenCTM().inverse(); const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(r); return [Math.min(1.1, Math.max(-0.1, p.x)), Math.min(1.0, Math.max(-0.1, -p.y))]; };
    handles.forEach(h => h.addEventListener('pointerdown', e => { drag = +h.dataset.i; svg.setPointerCapture(e.pointerId); e.preventDefault(); }));
    svg.addEventListener('pointermove', e => { if (drag < 0) return; P[drag] = pt(e); draw(); });
    svg.addEventListener('pointerup', () => { drag = -1; });
    handles.forEach(h => h.addEventListener('keydown', e => {
      const k = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key]; if (!k) return;
      const i = +h.dataset.i; P[i] = [P[i][0] + k[0], P[i][1] + k[1]]; draw(); e.preventDefault();
    }));
    draw('équilatéral');
  }

  /* ---------- 4. Trois maillages ---------- */
  if (!$('.mesh-grid')) return;
  function regularMesh(nx, ny) {
    const nodes = [], tris = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) nodes.push([i / nx, j / ny]);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const n00 = j * (nx + 1) + i, n10 = n00 + 1, n01 = n00 + nx + 1, n11 = n01 + 1;
      tris.push([n00, n10, n11], [n00, n11, n01]);
    }
    return { nodes, tris };
  }
  // générateur pseudo-aléatoire reproductible (mulberry32)
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const S = { nA: 15, nxB: 60, nyB: 4, pC: 45, seed: 42 };
  function build(k) {
    if (k === 'A') return regularMesh(S.nA, S.nA);
    if (k === 'B') return regularMesh(S.nxB, S.nyB);
    const m = regularMesh(15, 15), h = 1 / 15, amp = S.pC / 100 * h, r = rng(S.seed), eps = 1e-9;
    m.nodes.forEach(p => { if (p[0] > eps && p[0] < 1 - eps && p[1] > eps && p[1] < 1 - eps) { p[0] += (2 * r() - 1) * amp; p[1] += (2 * r() - 1) * amp; } });
    return m;
  }
  const meshes = {};
  const metricSel = $('#m-metric'), worstChk = $('#m-worst');
  const HIST = { ar: { lo: 1, hi: 30, thr: 5, lab: 'Aspect ratio' }, amin: { lo: 0, hi: 70, thr: 20, lab: 'Angle minimum (°)' }, skew: { lo: 0, hi: 1, thr: 0.85, lab: 'Skewness' } };
  const worstIdx = (q, k) => q.reduce((w, m, i) => (k === 'amin' ? m.amin < q[w].amin : m[k] > q[w][k]) ? i : w, 0);

  function sizeCanvas(cv, h) {
    const w = cv.clientWidth, dpr = window.devicePixelRatio || 1;
    cv.width = w * dpr; cv.height = (h || w) * dpr; cv.style.height = (h || w) + 'px';
    const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); return { x, w, h: h || w };
  }
  function drawMesh(k) {
    const card = $(`.mesh-card[data-mesh="${k}"]`), cv = $('.mesh-cv', card), M = meshes[k], key = metricSel.value;
    const { x, w } = sizeCanvas(cv), pad = 8, s = w - 2 * pad, X = p => pad + p[0] * s, Y = p => pad + (1 - p[1]) * s;
    x.clearRect(0, 0, w, w); x.lineWidth = 0.5; x.strokeStyle = 'rgba(1,34,65,.75)';
    M.tris.forEach((t, i) => {
      const P = t.map(n => M.nodes[n]);
      x.beginPath(); x.moveTo(X(P[0]), Y(P[0])); x.lineTo(X(P[1]), Y(P[1])); x.lineTo(X(P[2]), Y(P[2])); x.closePath();
      x.fillStyle = COL[cls[key](M.q[i][key])] + (i === M.hover ? 'ff' : '99'); x.fill(); x.stroke();
    });
    if (worstChk.checked) {
      const i = worstIdx(M.q, key), P = M.tris[i].map(n => M.nodes[n]);
      const cx = (X(P[0]) + X(P[1]) + X(P[2])) / 3, cy = (Y(P[0]) + Y(P[1]) + Y(P[2])) / 3;
      x.beginPath(); x.arc(cx, cy, 14, 0, 7); x.lineWidth = 2.5; x.strokeStyle = '#012241'; x.stroke();
      x.beginPath(); x.arc(cx, cy, 14, 0, 7); x.lineWidth = 1; x.strokeStyle = '#fff'; x.stroke();
    }
    M.tf = { pad, s };
  }
  function drawHist(k) {
    const card = $(`.mesh-card[data-mesh="${k}"]`), cv = $('.hist-cv', card), M = meshes[k], key = metricSel.value, H = HIST[key];
    const { x, w, h } = sizeCanvas(cv, 150), l = 30, b = 26, t = 8, r = 8, bins = 25, cnt = new Array(bins).fill(0);
    M.q.forEach(m => { const v = m[key]; let i = Math.floor((v - H.lo) / (H.hi - H.lo) * bins); i = Math.max(0, Math.min(bins - 1, i)); cnt[i]++; });
    const mx = Math.max(...cnt, 1), bw = (w - l - r) / bins;
    x.clearRect(0, 0, w, h); x.font = '10px Nunito Sans, sans-serif'; x.fillStyle = 'rgba(255,255,255,.75)';
    x.strokeStyle = 'rgba(255,255,255,.25)'; x.beginPath(); x.moveTo(l, t); x.lineTo(l, h - b); x.lineTo(w - r, h - b); x.stroke();
    cnt.forEach((c, i) => {
      const v = H.lo + (i + 0.5) * (H.hi - H.lo) / bins, bh = c / mx * (h - b - t);
      x.fillStyle = COL[cls[key](v)]; x.fillRect(l + i * bw + 1, h - b - bh, bw - 2, bh);
    });
    const tx = l + (H.thr - H.lo) / (H.hi - H.lo) * (w - l - r);
    x.setLineDash([4, 3]); x.strokeStyle = '#febfcc'; x.beginPath(); x.moveTo(tx, t); x.lineTo(tx, h - b); x.stroke(); x.setLineDash([]);
    x.fillStyle = 'rgba(255,255,255,.75)'; x.textAlign = 'center';
    [H.lo, (H.lo + H.hi) / 2, H.hi].forEach(v => x.fillText(fr(v, key === 'skew' ? 1 : 0), l + (v - H.lo) / (H.hi - H.lo) * (w - l - r), h - b + 13));
    x.fillText(H.lab, (l + w - r) / 2, h - 3);
    x.textAlign = 'right'; x.fillText(mx, l - 4, t + 8); x.fillText('0', l - 4, h - b);
  }
  function summary() {
    const med = a => { const s = [...a].sort((p, q) => p - q), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
    const td = (v, k, d) => `<td class="${cls[k](v)}">${k === 'amin' ? fr(v, 1) + '°' : fr(v, d)}</td>`;
    let h = '<thead><tr><th>Maillage</th><th>Nb de triangles</th><th>AR max</th><th>AR médian</th><th>Angle min</th><th>Skewness max</th></tr></thead><tbody>';
    Object.entries({ A: 'A · régulier', B: 'B · étiré', C: 'C · distordu' }).forEach(([k, n]) => {
      const q = meshes[k].q, ar = q.map(m => m.ar);
      h += `<tr><td>${n}</td><td>${q.length}</td>${td(Math.max(...ar), 'ar', 2)}${td(med(ar), 'ar', 2)}${td(Math.min(...q.map(m => m.amin)), 'amin')}${td(Math.max(...q.map(m => m.skew)), 'skew', 2)}</tr>`;
    });
    $('#m-summary').innerHTML = h + '</tbody>';
  }
  function update(keys = ['A', 'B', 'C']) {
    keys.forEach(k => { const M = build(k); M.q = M.tris.map(t => metrics(t.map(n => M.nodes[n]))); meshes[k] = M; });
    ['A', 'B', 'C'].forEach(k => { drawMesh(k); drawHist(k); });
    summary();
  }
  $$('.mesh-card input[type=range]').forEach(inp => inp.addEventListener('input', () => {
    S[inp.dataset.p] = +inp.value; $(`output[data-o="${inp.dataset.p}"]`).textContent = inp.value;
    update([inp.closest('.mesh-card').dataset.mesh]);
  }));
  $('#reroll').addEventListener('click', () => { S.seed = Math.floor(Math.random() * 1e9); update(['C']); });
  metricSel.addEventListener('change', () => update([]));
  worstChk.addEventListener('change', () => update([]));
  window.addEventListener('resize', () => update([]));

  // survol : infobulle sur le triangle pointé
  const tip = document.createElement('div'); tip.className = 'mesh-tip'; tip.hidden = true; document.body.appendChild(tip);
  const inside = (p, a, b, c) => { const s = (u, v, w) => (u[0] - w[0]) * (v[1] - w[1]) - (v[0] - w[0]) * (u[1] - w[1]); const d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
  $$('.mesh-card').forEach(card => {
    const k = card.dataset.mesh, cv = $('.mesh-cv', card);
    cv.addEventListener('pointermove', e => {
      const M = meshes[k], r = cv.getBoundingClientRect(), { pad, s } = M.tf;
      const p = [(e.clientX - r.left - pad) / s, 1 - (e.clientY - r.top - pad) / s];
      const i = M.tris.findIndex(t => inside(p, ...t.map(n => M.nodes[n])));
      if (i !== M.hover) { M.hover = i; drawMesh(k); }
      if (i < 0) { tip.hidden = true; return; }
      const m = M.q[i];
      tip.innerHTML = `Triangle n° ${i + 1}<br>AR <b>${fr(m.ar)}</b> · angle min <b>${fr(m.amin, 1)}°</b><br>skewness <b>${fr(m.skew)}</b>`;
      tip.style.left = e.clientX + 14 + 'px'; tip.style.top = e.clientY + 14 + 'px'; tip.hidden = false;
    });
    cv.addEventListener('pointerleave', () => { meshes[k].hover = -1; drawMesh(k); tip.hidden = true; });
  });
  update();
})();
