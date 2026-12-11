/* Briques communes des laboratoires interactifs des notebooks MICADO (sans dépendance). */
window.ML = (() => {
  const labs = {};
  const fr = (v, d = 2) => (v === null || v === undefined || !Number.isFinite(v)) ? '–'
    : v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const sci = v => { if (!Number.isFinite(v)) return '–'; if (v === 0) return '0'; const e = Math.floor(Math.log10(Math.abs(v))); return e >= -3 && e < 4 ? v.toLocaleString('fr-FR', { maximumSignificantDigits: 3 }) : (v / 10 ** e).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + '·10' + String(e).replace(/-/, '⁻').replace(/\d/g, c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c]); };

  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    }
    kids.flat().forEach(c => c != null && e.append(c.nodeType ? c : document.createTextNode(c)));
    return e;
  }

  /* Cadre d'un laboratoire : titre, consigne, colonne de réglages, zone de rendu */
  function panel(el, title, consigne, layout = 'side') {
    const ctrl = h('div', { class: 'lab-ctrl' }), view = h('div', { class: 'lab-view' });
    const root = h('div', { class: 'lab-card' },
      h('div', { class: 'lab-head' }, h('span', { class: 'lab-pill' }, 'Interactif'), h('h3', {}, title)),
      consigne ? h('p', { class: 'lab-hint' }, consigne) : null,
      h('div', { class: 'lab-grid ' + layout }, ctrl, view));
    el.replaceChildren(root);
    return { root, ctrl, view };
  }

  function slider(parent, o, onChange) {
    const out = h('output'), inp = h('input', { type: 'range', min: o.min, max: o.max, step: o.step || 1, value: o.value });
    const show = () => { out.textContent = (o.fmt ? o.fmt(+inp.value) : inp.value) + (o.unit ? ' ' + o.unit : ''); };
    inp.addEventListener('input', () => { show(); onChange && onChange(+inp.value); });
    show();
    parent.append(h('label', { class: 'lab-slider' }, h('span', {}, o.label, ' ', out), inp));
    return { get: () => +inp.value, set: v => { inp.value = v; show(); }, input: inp };
  }
  function select(parent, label, options, value, onChange) {
    const s = h('select', {}, options.map(([v, t]) => h('option', { value: v }, t)));
    s.value = value; s.addEventListener('change', () => onChange && onChange(s.value));
    parent.append(h('label', { class: 'lab-select' }, label, s));
    return s;
  }
  function check(parent, label, value, onChange) {
    const c = h('input', { type: 'checkbox' }); c.checked = value;
    c.addEventListener('change', () => onChange && onChange(c.checked));
    parent.append(h('label', { class: 'lab-check' }, c, label));
    return c;
  }
  function button(parent, text, onClick, cls = 'btn small') { const b = h('button', { type: 'button', class: cls }, text); b.addEventListener('click', onClick); parent.append(b); return b; }
  function stats(parent) {
    const box = h('div', { class: 'lab-stats' }); parent.append(box);
    return items => { box.innerHTML = items.map(([l, v, c, s]) => `<div class="lab-stat ${c || ''}"><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ''}</div>`).join(''); };
  }
  function note(parent, cls = 'lab-note') { const p = h('p', { class: cls }); parent.append(p); return t => { p.innerHTML = t; }; }

  /* Canvas à la bonne résolution */
  function canvas(parent, ratio = 0.6, cls = '') {
    const cv = h('canvas', { class: 'lab-cv ' + cls }); parent.append(cv);
    cv.ratio = ratio;
    cv.prep = () => {
      const w = cv.clientWidth || parent.clientWidth || 600, hh = Math.round(w * cv.ratio), d = window.devicePixelRatio || 1;
      cv.width = w * d; cv.height = hh * d; cv.style.height = hh + 'px';
      const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, hh);
      x.font = '12px "Nunito Sans", sans-serif'; return { x, w, h: hh };
    };
    return cv;
  }

  /* Graphique XY (lignes, points, échelles log) */
  const PAL = ['#007050', '#e04b5f', '#38587b', '#f0a03c', '#7b4fb0', '#00a2c7', '#012241'];
  function niceTicks(a, b, n = 5) {
    const span = b - a || 1, step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0)), r = step0 / mag;
    const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag, t = [];
    for (let v = Math.ceil(a / step) * step; v <= b + step * 1e-9; v += step) t.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return t;
  }
  function plot(cv, o) {
    const { x, w, h: H } = cv.prep();
    const m = { l: 58, r: 14, t: o.title ? 26 : 12, b: 42 };
    const all = o.series.filter(s => !s.hidden);
    const xs = all.flatMap(s => s.x), ys = all.flatMap(s => s.y).concat((o.hlines || []).map(l => l.y));
    const lx = !!o.logx, ly = !!o.logy, T = (v, lg) => lg ? Math.log10(v) : v;
    let x0 = o.xmin ?? Math.min(...xs), x1 = o.xmax ?? Math.max(...xs), y0 = o.ymin ?? Math.min(...ys.filter(Number.isFinite)), y1 = o.ymax ?? Math.max(...ys.filter(Number.isFinite));
    if (!ly && o.ymin === undefined) { const pad = (y1 - y0) * 0.08 || Math.abs(y1) * 0.1 || 1; y0 -= pad; y1 += pad; }
    if (ly && o.ymin === undefined) { y0 /= 1.5; y1 *= 1.5; }
    const X0 = T(x0, lx), X1 = T(x1, lx), Y0 = T(y0, ly), Y1 = T(y1, ly);
    const px = v => m.l + (T(v, lx) - X0) / (X1 - X0 || 1) * (w - m.l - m.r);
    const py = v => H - m.b - (T(v, ly) - Y0) / (Y1 - Y0 || 1) * (H - m.t - m.b);
    x.strokeStyle = '#e6e0d6'; x.fillStyle = '#4b5d72'; x.lineWidth = 1;
    const ticks = (a, b, lg) => {
      if (!lg) return niceTicks(a, b);
      const n = Math.floor(b) - Math.ceil(a) + 1, pas = n > 12 ? 3 : n > 6 ? 2 : 1; // trop de décades : on n'en garde qu'une sur deux ou trois
      return Array.from({ length: Math.max(0, n) }, (_, i) => Math.ceil(a) + i).filter(e => e % pas === 0).map(e => 10 ** e);
    };
    const tf = (v, lg) => lg ? sci(v) : (o.tickFmt ? o.tickFmt(v) : (Math.abs(v) >= 1e4 || (Math.abs(v) < 1e-2 && v !== 0) ? sci(v) : fr(v, Math.abs(v) < 1 && v !== 0 ? 2 : Number.isInteger(v) ? 0 : 1)));
    x.textAlign = 'center';
    ticks(X0, X1, lx).forEach(v => { const p = px(v); if (p < m.l - 1 || p > w - m.r + 1) return; x.beginPath(); x.moveTo(p, m.t); x.lineTo(p, H - m.b); x.stroke(); x.fillText(tf(v, lx), p, H - m.b + 15); });
    x.textAlign = 'right';
    ticks(Y0, Y1, ly).forEach(v => { const p = py(v); if (p < m.t - 1 || p > H - m.b + 1) return; x.beginPath(); x.moveTo(m.l, p); x.lineTo(w - m.r, p); x.stroke(); x.fillText(tf(v, ly), m.l - 6, p + 4); });
    x.strokeStyle = '#012241'; x.beginPath(); x.moveTo(m.l, m.t); x.lineTo(m.l, H - m.b); x.lineTo(w - m.r, H - m.b); x.stroke();
    x.fillStyle = '#012241'; x.textAlign = 'center'; x.font = '600 12px "Nunito Sans", sans-serif';
    if (o.xlabel) x.fillText(o.xlabel, (m.l + w - m.r) / 2, H - 6);
    if (o.title) x.fillText(o.title, (m.l + w - m.r) / 2, 16);
    if (o.ylabel) { x.save(); x.translate(13, (m.t + H - m.b) / 2); x.rotate(-Math.PI / 2); x.fillText(o.ylabel, 0, 0); x.restore(); }
    x.save(); x.beginPath(); x.rect(m.l, m.t, w - m.l - m.r, H - m.t - m.b); x.clip();
    (o.hlines || []).forEach(l => { x.strokeStyle = l.color || '#999'; x.setLineDash(l.dash || [5, 4]); x.lineWidth = 1.3; x.beginPath(); x.moveTo(m.l, py(l.y)); x.lineTo(w - m.r, py(l.y)); x.stroke(); });
    x.setLineDash([]);
    all.forEach((s, k) => {
      const c = s.color || PAL[k % PAL.length]; x.strokeStyle = c; x.fillStyle = c; x.lineWidth = s.width || 2; x.setLineDash(s.dash || []);
      if (s.line !== false) { x.beginPath(); let up = false; s.x.forEach((v, i) => { const Y = s.y[i]; if (!Number.isFinite(Y) || (ly && Y <= 0)) { up = false; return; } up ? x.lineTo(px(v), py(Y)) : x.moveTo(px(v), py(Y)); up = true; }); x.stroke(); }
      x.setLineDash([]);
      if (s.points) s.x.forEach((v, i) => { if (!Number.isFinite(s.y[i])) return; x.beginPath(); x.arc(px(v), py(s.y[i]), s.r || 3.5, 0, 7); x.fill(); });
    });
    x.restore();
    const leg = all.filter(s => s.label).concat((o.hlines || []).filter(l => l.label).map(l => ({ ...l, dash: l.dash || [5, 4], hl: true })));
    if (leg.length && o.legend !== false) {
      x.font = '12px "Nunito Sans", sans-serif'; const lw = Math.max(...leg.map(s => x.measureText(s.label).width)) + 40, lh = 18;
      const lx0 = o.legendLeft ? m.l + 8 : w - m.r - lw - 6, ly0 = m.t + 6;
      x.fillStyle = 'rgba(255,255,255,.88)'; x.fillRect(lx0, ly0, lw, leg.length * lh + 6);
      leg.forEach((s, k) => { const c = s.color || PAL[all.indexOf(s) % PAL.length]; const yy = ly0 + 12 + k * lh; x.strokeStyle = c; x.fillStyle = c; x.lineWidth = 2; x.setLineDash(s.dash || []); if (s.line !== false) { x.beginPath(); x.moveTo(lx0 + 6, yy); x.lineTo(lx0 + 26, yy); x.stroke(); } x.setLineDash([]); if (s.points) { x.beginPath(); x.arc(lx0 + 16, yy, 3.5, 0, 7); x.fill(); } x.fillStyle = '#012241'; x.textAlign = 'left'; x.fillText(s.label, lx0 + 32, yy + 4); });
    }
    return { px, py, m, w, h: H };
  }

  /* Palettes de couleurs */
  const MAPS = {
    viridis: ['#440154', '#472c7a', '#3b518b', '#2c718e', '#21908d', '#27ad81', '#5cc863', '#aadc32', '#fde725'],
    plasma: ['#0d0887', '#4c02a1', '#7e03a8', '#a92395', '#cc4778', '#e56b5d', '#f89441', '#fdc328', '#f0f921'],
    inferno: ['#000004', '#1f0c48', '#550f6d', '#88226a', '#ba3655', '#e35933', '#f98e09', '#f8c931', '#fcffa4'],
    magma: ['#000004', '#1c1044', '#4f127b', '#812581', '#b5367a', '#e55964', '#fb8761', '#fec287', '#fcfdbf'],
    jet: ['#00007f', '#0000ff', '#007fff', '#00ffff', '#7fff7f', '#ffff00', '#ff7f00', '#ff0000', '#7f0000'],
    rdbu: ['#053061', '#2166ac', '#4393c3', '#92c5de', '#f7f7f7', '#f4a582', '#d6604d', '#b2182b', '#67001f'],
    gris: ['#ffffff', '#000000'],
  };
  const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const LUT = {};
  function cmap(name) {
    if (!LUT[name]) {
      const a = MAPS[name].map(hex), n = 256, t = new Uint8ClampedArray(n * 3);
      for (let i = 0; i < n; i++) { const f = i / (n - 1) * (a.length - 1), k = Math.min(a.length - 2, Math.floor(f)), u = f - k; for (let j = 0; j < 3; j++) t[i * 3 + j] = a[k][j] + (a[k + 1][j] - a[k][j]) * u; }
      LUT[name] = t;
    }
    const t = LUT[name];
    return v => { const i = Math.max(0, Math.min(255, Math.round((Number.isFinite(v) ? v : 0) * 255))) * 3; return [t[i], t[i + 1], t[i + 2]]; };
  }
  const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  function colorbar(x, X, Y, W, H, map, vmin, vmax, label, fmt = v => fr(v, 2)) {
    const f = cmap(map);
    for (let i = 0; i < H; i++) { x.fillStyle = css(f(1 - i / (H - 1))); x.fillRect(X, Y + i, W, 1.2); }
    x.strokeStyle = '#012241'; x.lineWidth = 1; x.strokeRect(X, Y, W, H);
    x.fillStyle = '#012241'; x.textAlign = 'left'; x.font = '11px "Nunito Sans", sans-serif';
    [0, 0.5, 1].forEach(t => x.fillText(fmt(vmax - t * (vmax - vmin)), X + W + 4, Y + t * H + 4));
    if (label) { x.save(); x.translate(X + W + 52, Y + H / 2); x.rotate(-Math.PI / 2); x.textAlign = 'center'; x.fillText(label, 0, 0); x.restore(); }
  }
  /* Champ scalaire sur une grille rectangulaire → image */
  function heat(x, X, Y, W, H, nx, ny, val, map, vmin, vmax, smooth = true) {
    const img = x.createImageData(nx, ny), f = cmap(map);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = val(i, j), k = ((ny - 1 - j) * nx + i) * 4;
      if (!Number.isFinite(v)) { img.data[k + 3] = 0; continue; }
      const c = f((v - vmin) / (vmax - vmin || 1)); img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
    const tmp = document.createElement('canvas'); tmp.width = nx; tmp.height = ny; tmp.getContext('2d').putImageData(img, 0, 0);
    x.imageSmoothingEnabled = smooth; x.drawImage(tmp, X, Y, W, H); x.imageSmoothingEnabled = true;
  }
  /* Regroupe les rendus d'une même frame */
  function scheduler(fn) { let on = false; return () => { if (on) return; on = true; requestAnimationFrame(() => { on = false; fn(); }); }; }
  /* Générateur pseudo-aléatoire reproductible */
  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const linspace = (a, b, n) => Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
  const onResize = fn => { let t; window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(fn, 120); }); };

  return { labs, fr, sci, h, panel, slider, select, check, button, stats, note, canvas, plot, cmap, css, colorbar, heat, scheduler, rng, linspace, onResize, PAL };
})();
