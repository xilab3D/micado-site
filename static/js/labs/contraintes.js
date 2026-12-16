/* Laboratoires : cercle de Mohr et plaque trouée de Kirsch (formules du notebook). */
(() => {
  const princ = (sx, sy, t) => { const m = (sx + sy) / 2, R = Math.hypot((sx - sy) / 2, t); return [m + R, m - R, R, m]; };
  const vm2 = (sx, sy, t) => Math.sqrt(sx * sx - sx * sy + sy * sy + 3 * t * t);

  ML.labs.mohr = el => {
    const { ctrl, view } = ML.panel(el, 'Cercle de Mohr et critères', 'Réglez l’état de contrainte plan (σ₃ = 0) : le cercle, les contraintes principales et les trois critères (Von Mises, Tresca, Rankine) suivent.');
    const S = { sx: 80, sy: -40, t: 30 };
    const sl = {};
    const go = ML.scheduler(draw);
    const pre = ML.h('div', { class: 'presets' }); ctrl.append(pre);
    [['Traction', 100, 0, 0], ['Compression', -100, 0, 0], ['Cisaillement pur', 0, 0, 50], ['Mixte', 80, -40, 30], ['Biaxial égal', 100, 100, 0]].forEach(([n, a, b, c]) =>
      ML.button(pre, n, () => { Object.assign(S, { sx: a, sy: b, t: c }); sl.sx.set(a); sl.sy.set(b); sl.t.set(c); go(); }, 'chip'));
    sl.sx = ML.slider(ctrl, { label: 'σxx', min: -200, max: 200, value: S.sx, unit: 'MPa' }, v => { S.sx = v; go(); });
    sl.sy = ML.slider(ctrl, { label: 'σyy', min: -200, max: 200, value: S.sy, unit: 'MPa' }, v => { S.sy = v; go(); });
    sl.t = ML.slider(ctrl, { label: 'σxy (cisaillement)', min: -150, max: 150, value: S.t, unit: 'MPa' }, v => { S.t = v; go(); });
    const two = ML.h('div', { class: 'lab-two' }); view.append(two);
    const c1 = ML.canvas(two, 0.85), c2 = ML.canvas(two, 0.85), stats = ML.stats(view), note = ML.note(view);
    function draw() {
      const { sx, sy, t } = S, [s1, s2, R, m] = princ(sx, sy, t), th = 0.5 * Math.atan2(2 * t, sx - sy);
      // cercle
      { const { x, w, h } = c1.prep(), lim = Math.max(60, Math.abs(m) + R, R) * 1.25, sc = Math.min(w, h) / 2 / lim, cx = w / 2 - m * sc * 0, cy = h / 2;
        const P = (s, tau) => [cx + s * sc, cy - tau * sc];
        x.strokeStyle = '#d9d3c7'; x.beginPath(); x.moveTo(0, cy); x.lineTo(w, cy); x.moveTo(cx, 0); x.lineTo(cx, h); x.stroke();
        x.fillStyle = '#4b5d72'; x.font = '12px "Nunito Sans"'; x.fillText('σ', w - 14, cy - 6); x.fillText('τ', cx + 6, 14);
        x.strokeStyle = '#38587b'; x.lineWidth = 2.5; x.beginPath(); x.arc(...P(m, 0), R * sc, 0, 7); x.stroke();
        x.strokeStyle = '#e04b5f'; x.lineWidth = 2; x.beginPath(); x.moveTo(...P(sx, t)); x.lineTo(...P(sy, -t)); x.stroke();
        [[sx, t, '(σxx, σxy)'], [sy, -t, '(σyy, −σxy)']].forEach(([a, b, l]) => { const q = P(a, b), up = q[1] <= cy; x.fillStyle = '#e04b5f'; x.beginPath(); x.arc(...q, 5, 0, 7); x.fill(); x.fillStyle = '#012241'; x.textAlign = a >= m ? 'left' : 'right'; x.fillText(l, q[0] + (a >= m ? 8 : -8), q[1] + (up ? -8 : 16)); x.textAlign = 'left'; });
        [[s1, 'σ₁'], [s2, 'σ₂']].forEach(([a, l]) => { x.fillStyle = '#007050'; x.fillRect(P(a, 0)[0] - 5, cy - 5, 10, 10); x.fillStyle = '#012241'; x.textAlign = 'center'; x.fillText(`${l} = ${ML.fr(a, 1)}`, P(a, 0)[0] + (l === 'σ₁' ? 34 : -34), cy - 10); x.textAlign = 'left'; });
        x.fillStyle = '#012241'; x.font = '600 12px "Nunito Sans"'; x.fillText('Cercle de Mohr (MPa)', 8, 16);
      }
      // élément orienté dans les directions principales
      { const { x, w, h } = c2.prep(), cx = w / 2, cy = h / 2, a = Math.min(w, h) * 0.17;
        const sq = (ang, col, fill) => { x.save(); x.translate(cx, cy); x.rotate(-ang); x.fillStyle = fill; x.strokeStyle = col; x.lineWidth = 2; x.fillRect(-a, -a, 2 * a, 2 * a); x.strokeRect(-a, -a, 2 * a, 2 * a); x.restore(); };
        sq(0, 'rgba(1,34,65,.35)', 'rgba(1,34,65,.04)'); sq(th, '#007050', 'rgba(0,162,116,.14)');
        const arrow = (ang, val, lab) => {
          if (Math.abs(val) < 0.5) return; const L = 20 + Math.min(60, Math.abs(val) * 0.35), out = val > 0;
          [1, -1].forEach(sg => { const ux = Math.cos(ang) * sg, uy = -Math.sin(ang) * sg, bx = cx + ux * (a + 6), by = cy + uy * (a + 6), ex = bx + ux * L, ey = by + uy * L;
            const [s0, s1_] = out ? [[bx, by], [ex, ey]] : [[ex, ey], [bx, by]];
            x.strokeStyle = x.fillStyle = val > 0 ? '#e04b5f' : '#2166ac'; x.lineWidth = 3; x.beginPath(); x.moveTo(...s0); x.lineTo(...s1_); x.stroke();
            const d = Math.atan2(s1_[1] - s0[1], s1_[0] - s0[0]); x.beginPath(); x.moveTo(...s1_); x.lineTo(s1_[0] - 10 * Math.cos(d - 0.4), s1_[1] - 10 * Math.sin(d - 0.4)); x.lineTo(s1_[0] - 10 * Math.cos(d + 0.4), s1_[1] - 10 * Math.sin(d + 0.4)); x.fill();
            if (sg === 1) { x.fillStyle = '#012241'; x.font = '600 12px "Nunito Sans"'; x.fillText(lab, ex + ux * 8 - 10, ey + uy * 8 + 4); } });
        };
        arrow(th, s1, 'σ₁'); arrow(th + Math.PI / 2, s2, 'σ₂');
        x.fillStyle = '#012241'; x.font = '600 12px "Nunito Sans"'; x.fillText(`Directions principales : θp = ${ML.fr(th * 180 / Math.PI, 1)}°`, 8, 16);
        x.font = '11px "Nunito Sans"'; x.fillStyle = '#4b5d72'; x.fillText('rouge : traction · bleu : compression', 8, h - 8);
      }
      const VM = vm2(sx, sy, t), tresca = Math.max(Math.abs(s1 - s2), Math.abs(s1), Math.abs(s2));
      stats([['σ₁', ML.fr(s1, 1) + ' MPa'], ['σ₂', ML.fr(s2, 1) + ' MPa'], ['τmax (plan)', ML.fr(R, 1) + ' MPa'], ['Von Mises', ML.fr(VM, 1) + ' MPa', 'g', 'sans signe'], ['Tresca', ML.fr(tresca, 1) + ' MPa', '', 'max |σi − σj|'], ['Rankine', ML.fr(Math.max(s1, 0), 1) + ' / ' + ML.fr(Math.min(s2, 0), 1), '', 'traction / compression']]);
      note(Math.abs(sx - sy) < 1 && Math.abs(t) < 1 && Math.abs(sx) > 1 ? 'État <b>biaxial égal</b> : le cercle se réduit à un point. Von Mises vaut |σ| alors que Tresca, avec σ₃ = 0, vaut aussi |σ| : ce n’est qu’en 3D hydrostatique (σ₁ = σ₂ = σ₃) que Von Mises tombe à zéro.'
        : s1 > 0 && s2 < 0 ? 'Le cercle coupe l’axe τ : <b>une direction en traction, l’autre en compression</b>. Von Mises ne dit pas lequel domine, regardez σ₁ et σ₂.'
          : s2 >= 0 ? 'Tout en <b>traction</b> : critique pour un matériau fragile (Rankine sur σ₁).' : 'Tout en <b>compression</b> : un matériau fragile (fonte, béton) résiste bien mieux qu’en traction, ce que Von Mises ignore.');
    }
    draw(); ML.onResize(draw);
  };

  /* Champ de Kirsch : plaque infinie, trou de rayon a = 1, traction σ∞ selon x */
  function kirsch(x, y, s) {
    const r = Math.hypot(x, y); if (r < 1) return null;
    const th = Math.atan2(y, x), a2 = 1 / (r * r), a4 = a2 * a2, c2 = Math.cos(2 * th), s2 = Math.sin(2 * th);
    const rr = 0.5 * s * (1 - a2) + 0.5 * s * (1 - 4 * a2 + 3 * a4) * c2, tt = 0.5 * s * (1 + a2) - 0.5 * s * (1 + 3 * a4) * c2, rt = -0.5 * s * (1 + 2 * a2 - 3 * a4) * s2;
    const c = Math.cos(th), sn = Math.sin(th);
    return [rr * c * c + tt * sn * sn - 2 * rt * c * sn, rr * sn * sn + tt * c * c + 2 * rt * c * sn, (rr - tt) * c * sn + rt * (c * c - sn * sn)];
  }
  ML.labs.kirsch = el => {
    const { ctrl, view } = ML.panel(el, 'Plaque trouée : même pièce, deux lectures', 'Comparez la lecture « ductile » (Von Mises / σy) et la lecture « fragile » (traction / σut, compression / σuc) pour une fonte. Le contour blanc marque un taux de charge de 1. Survolez la plaque pour lire les valeurs.');
    const S = { champ: 'fragile', sinf: 100, sy: 250, sut: 250, suc: 800 };
    const go = ML.scheduler(draw);
    ML.select(ctrl, 'Champ affiché', [['vm', 'Von Mises (MPa)'], ['s1', 'σ₁ principale max (MPa)'], ['s2', 'σ₂ principale min (MPa)'], ['sxx', 'σxx (MPa)'], ['syy', 'σyy (MPa)'], ['ductile', 'Taux de charge ductile VM/σy'], ['fragile', 'Taux de charge fragile (Rankine asymétrique)']], S.champ, v => { S.champ = v; go(); });
    ML.slider(ctrl, { label: 'Chargement σ∞', min: 10, max: 200, step: 5, value: S.sinf, unit: 'MPa' }, v => { S.sinf = v; go(); });
    ML.slider(ctrl, { label: 'Limite ductile σy', min: 100, max: 600, step: 10, value: S.sy, unit: 'MPa' }, v => { S.sy = v; go(); });
    ML.slider(ctrl, { label: 'Fonte : traction σut', min: 100, max: 600, step: 10, value: S.sut, unit: 'MPa' }, v => { S.sut = v; go(); });
    ML.slider(ctrl, { label: 'Fonte : compression σuc', min: 200, max: 1500, step: 50, value: S.suc, unit: 'MPa' }, v => { S.suc = v; go(); });
    const cv = ML.canvas(view, 0.8), stats = ML.stats(view), read = ML.note(view);
    const val = (X, Y) => {
      const k = kirsch(X, Y, S.sinf); if (!k) return NaN; const [sx, sy, t] = k, [s1, s2] = princ(sx, sy, t);
      switch (S.champ) { case 'vm': return vm2(sx, sy, t); case 's1': return s1; case 's2': return s2; case 'sxx': return sx; case 'syy': return sy; case 'ductile': return vm2(sx, sy, t) / S.sy; default: return Math.max(s1 / S.sut, -s2 / S.suc); }
    };
    let geo = null;
    function draw() {
      const { x, w, h } = cv.prep(), N = 220, side = Math.min(w - 110, h - 20), X0 = 10, Y0 = (h - side) / 2;
      const grid = new Float64Array(N * N); let mn = Infinity, mx = -Infinity;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = val(-3 + 6 * (i + 0.5) / N, -3 + 6 * (j + 0.5) / N); grid[j * N + i] = v; if (Number.isFinite(v)) { mn = Math.min(mn, v); mx = Math.max(mx, v); } }
      const rate = S.champ === 'ductile' || S.champ === 'fragile', div = ['s1', 's2', 'sxx', 'syy'].includes(S.champ);
      let vmin = rate ? 0 : mn, vmax = rate ? 1.5 : mx, map = rate ? 'magma' : div ? 'rdbu' : 'inferno';
      if (div) { const a = Math.max(Math.abs(mn), Math.abs(mx)); vmin = -a; vmax = a; }
      ML.heat(x, X0, Y0, side, side, N, N, (i, j) => grid[j * N + i], map, vmin, vmax);
      if (rate) { x.fillStyle = '#fff'; for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) { const a = grid[j * N + i], b = grid[j * N + i - 1], c = grid[(j - 1) * N + i]; if ((a - 1) * (b - 1) < 0 || (a - 1) * (c - 1) < 0) x.fillRect(X0 + i * side / N - 1, Y0 + side - j * side / N - 1, 2.2, 2.2); } }
      x.strokeStyle = '#00d0ff'; x.lineWidth = 1.5; x.beginPath(); x.arc(X0 + side / 2, Y0 + side / 2, side / 6, 0, 7); x.stroke();
      x.font = '700 13px "Nunito Sans"'; x.textAlign = 'center'; x.lineWidth = 3; x.strokeStyle = 'rgba(1,34,65,.75)'; x.fillStyle = '#fff';
      [['← σ∞', X0 + 30], ['σ∞ →', X0 + side - 30]].forEach(([t, px]) => { x.strokeText(t, px, Y0 + 18); x.fillText(t, px, Y0 + 18); });
      ML.colorbar(x, w - 80, Y0 + 10, 14, side - 20, map, vmin, vmax, rate ? 'taux de charge' : 'MPa', v => ML.fr(v, rate ? 2 : 0));
      geo = { X0, Y0, side };
      const kmaxVM = 3 * S.sinf; // pic de Kirsch : σθθ = 3σ∞ en haut/bas du trou
      const fr = (() => { let m = 0; for (const v of grid) if (Number.isFinite(v)) m = Math.max(m, v); return m; })();
      stats([['Pic σθθ (haut/bas du trou)', ML.fr(kmaxVM, 0) + ' MPa', '', 'Kt = 3'], ['Compression (gauche/droite)', ML.fr(-S.sinf, 0) + ' MPa', '', 'σθθ = −σ∞'],
        ['Max du champ affiché', ML.fr(fr, rate ? 2 : 0), rate ? (fr >= 1 ? 'r' : 'g') : ''], ['Lecture ductile', ML.fr(kmaxVM / S.sy, 2), kmaxVM / S.sy >= 1 ? 'r' : 'g', 'max VM / σy'], ['Lecture fragile', ML.fr(Math.max(kmaxVM / S.sut, S.sinf / S.suc), 2), Math.max(kmaxVM / S.sut, S.sinf / S.suc) >= 1 ? 'r' : 'g', 'max taux Rankine']]);
      read('Survolez la plaque pour lire σxx, σyy, σxy, σ₁, σ₂ et Von Mises en un point.');
    }
    cv.addEventListener('pointermove', e => {
      if (!geo) return; const r = cv.getBoundingClientRect(), X = -3 + 6 * (e.clientX - r.left - geo.X0) / geo.side, Y = 3 - 6 * (e.clientY - r.top - geo.Y0) / geo.side;
      const k = Math.abs(X) <= 3 && Math.abs(Y) <= 3 ? kirsch(X, Y, S.sinf) : null; if (!k) return;
      const [s1, s2] = princ(...k);
      read(`En (${ML.fr(X, 2)} ; ${ML.fr(Y, 2)}) : σxx = <b>${ML.fr(k[0], 1)}</b>, σyy = <b>${ML.fr(k[1], 1)}</b>, σxy = <b>${ML.fr(k[2], 1)}</b> · σ₁ = <b>${ML.fr(s1, 1)}</b>, σ₂ = <b>${ML.fr(s2, 1)}</b> · Von Mises = <b>${ML.fr(vm2(...k), 1)}</b> MPa`);
    });
    draw(); ML.onResize(draw);
  };
})();
