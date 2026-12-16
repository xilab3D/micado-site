/* Laboratoire : coupe XZ de la poutre cantilever en C3D8 (champs analytiques aux nœuds, comme dans le notebook),
   déformée amplifiée et sous-découpage du visualisateur. */
ML.labs.poutre = el => {
  const { ctrl, view } = ML.panel(el, 'La coupe XZ, comme dans un visualisateur',
    'Les valeurs sont connues aux nœuds (solution d’Euler-Bernoulli). Le visualisateur sous-découpe chaque élément, interpole avec les fonctions de forme et colorie. Changez le maillage et le sous-découpage, puis survolez la poutre.');
  const L = 1, b = 0.1, hh = 0.1, E = 210e9, I = b * hh ** 3 / 12;
  const S = { champ: 'sxx', nx: 10, nz: 4, P: 1000, amp: 200, sub: 6 };
  const go = ML.scheduler(draw);
  ML.select(ctrl, 'Champ affiché', [['uz', 'Déplacement u_z (mm)'], ['sxx', 'Contrainte σxx (MPa)'], ['txz', 'Cisaillement τxz (MPa)'], ['vm', 'Von Mises (MPa)']], S.champ, v => { S.champ = v; go(); });
  ML.slider(ctrl, { label: 'Éléments sur la longueur', min: 1, max: 30, value: S.nx }, v => { S.nx = v; go(); });
  ML.slider(ctrl, { label: 'Éléments dans la hauteur', min: 1, max: 8, value: S.nz }, v => { S.nz = v; go(); });
  ML.slider(ctrl, { label: 'Sous-découpage du visualisateur', min: 1, max: 8, value: S.sub, fmt: v => v + ' × ' + v }, v => { S.sub = v; go(); });
  ML.slider(ctrl, { label: 'Charge P', min: 100, max: 5000, step: 100, value: S.P, unit: 'N' }, v => { S.P = v; go(); });
  ML.slider(ctrl, { label: 'Amplification de la déformée', min: 0, max: 1000, step: 10, value: S.amp, fmt: v => '×' + v }, v => { S.amp = v; go(); });
  const cv = ML.canvas(view, 0.5), stats = ML.stats(view), read = ML.note(view);
  /* Solution analytique du notebook (Euler-Bernoulli), en un point (x, z) du plan y = 0 */
  const sol = (x, z) => {
    const P = S.P, uz = -P / (6 * E * I) * (3 * L * x * x - x ** 3), dw = -P / (6 * E * I) * (6 * L * x - 3 * x * x), ux = -z * dw;
    const sxx = P * (L - x) * z / I, txz = P / (2 * I) * (hh * hh / 4 - z * z);
    return { ux, uz, sxx, txz, vm: Math.sqrt(sxx * sxx + 3 * txz * txz) };
  };
  const pick = (s, k) => k === 'uz' ? s.uz * 1e3 : s[k] / 1e6;
  let G = null;
  function draw() {
    const { x, w, h } = cv.prep(), { nx, nz, sub, champ, amp } = S;
    // valeurs nodales
    const nodes = [];
    for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) { const X = L * i / nx, Z = -hh / 2 + hh * k / nz, s = sol(X, Z); nodes.push({ X, Z, dx: s.ux, dz: s.uz, v: pick(s, champ) }); }
    const nid = (i, k) => i * (nz + 1) + k, vals = nodes.map(n => n.v);
    let vmin = Math.min(...vals), vmax = Math.max(...vals);
    const div = champ === 'sxx' || champ === 'uz';
    if (div && vmin < 0 && vmax > 0) { const a = Math.max(-vmin, vmax); vmin = -a; vmax = a; } else if (vmax - vmin < 1e-12) { vmax = vmin + 1; }
    const map = champ === 'vm' || champ === 'txz' ? 'inferno' : 'rdbu', f = ML.cmap(map);
    // cadrage : poutre déformée, repère orthonormé
    const zmin = -hh / 2 + Math.min(0, sol(L, 0).uz * amp) - 0.02, zmax = hh / 2 + 0.03, xmax = L + 0.02, xmin = -0.03;
    const sc = Math.min((w - 110) / (xmax - xmin), (h - 20) / (zmax - zmin)), ox = 10, oy = (h - sc * (zmax - zmin)) / 2;
    const P2 = (X, Z) => [ox + (X - xmin) * sc, oy + (zmax - Z) * sc];
    const quads = [];
    let emax = 0;
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const c = [nodes[nid(i, k)], nodes[nid(i + 1, k)], nodes[nid(i + 1, k + 1)], nodes[nid(i, k + 1)]];
      // fonctions de forme bilinéaires de la face (coupe η = 0 d'un C3D8)
      const N = (xi, ze) => [(1 - xi) * (1 - ze) / 4, (1 + xi) * (1 - ze) / 4, (1 + xi) * (1 + ze) / 4, (1 - xi) * (1 + ze) / 4];
      const at = (xi, ze) => { const n = N(xi, ze); let X = 0, Z = 0, dx = 0, dz = 0, v = 0; n.forEach((a, q) => { X += a * c[q].X; Z += a * c[q].Z; dx += a * c[q].dx; dz += a * c[q].dz; v += a * c[q].v; }); return { X, Z, dx, dz, v }; };
      for (let a = 0; a < sub; a++) for (let d = 0; d < sub; d++) {
        const t = q => -1 + 2 * q / sub, m = at(t(a + 0.5), t(d + 0.5));
        const pts = [[t(a), t(d)], [t(a + 1), t(d)], [t(a + 1), t(d + 1)], [t(a), t(d + 1)]].map(([xi, ze]) => { const p = at(xi, ze); return P2(p.X + p.dx * amp, p.Z + p.dz * amp); });
        x.fillStyle = ML.css(f((m.v - vmin) / (vmax - vmin))); x.strokeStyle = x.fillStyle; x.lineWidth = 0.6;
        x.beginPath(); pts.forEach((p, q) => q ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fill(); x.stroke();
        emax = Math.max(emax, Math.abs(m.v - pick(sol(m.X, m.Z), champ)));
      }
      quads.push(c);
    }
    // arêtes des éléments, encastrement, charge
    x.strokeStyle = 'rgba(1,34,65,.55)'; x.lineWidth = 0.8;
    quads.forEach(c => { x.beginPath(); c.forEach((n, q) => { const p = P2(n.X + n.dx * amp, n.Z + n.dz * amp); q ? x.lineTo(...p) : x.moveTo(...p); }); x.closePath(); x.stroke(); });
    x.fillStyle = '#012241'; nodes.forEach(n => { if (nx * nz <= 120) { const p = P2(n.X + n.dx * amp, n.Z + n.dz * amp); x.beginPath(); x.arc(...p, 2, 0, 7); x.fill(); } });
    const a0 = P2(0, hh / 2 + 0.015), a1 = P2(0, -hh / 2 - 0.015); x.strokeStyle = '#012241'; x.lineWidth = 4; x.beginPath(); x.moveTo(...a0); x.lineTo(...a1); x.stroke();
    const tip = sol(L, hh / 2), pt = P2(L + tip.ux * amp, hh / 2 + tip.uz * amp);
    x.strokeStyle = x.fillStyle = '#e04b5f'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(pt[0], pt[1] - 34); x.lineTo(pt[0], pt[1] - 4); x.stroke(); x.beginPath(); x.moveTo(pt[0], pt[1] - 2); x.lineTo(pt[0] - 6, pt[1] - 13); x.lineTo(pt[0] + 6, pt[1] - 13); x.fill();
    x.font = '700 12px "Nunito Sans"'; x.textAlign = 'right'; x.fillText('P', pt[0] - 8, pt[1] - 22);
    ML.colorbar(x, w - 86, 14, 14, h - 28, map, vmin, vmax, champ === 'uz' ? 'mm' : 'MPa', v => ML.fr(v, Math.abs(vmax) < 10 ? 2 : 1));
    G = { P2, sc, ox, oy, xmin, zmax };
    const fleche = sol(L, 0).uz * 1e3, smax = S.P * L * (hh / 2) / I / 1e6, tmax = 1.5 * S.P / (b * hh) / 1e6;
    stats([['Flèche en bout', ML.fr(fleche, 4) + ' mm', '', 'PL³ / 3EI'], ['σxx max (encastrement)', ML.fr(smax, 2) + ' MPa'], ['τxz max (axe neutre)', ML.fr(tmax, 3) + ' MPa', '', '3P / 2bh'],
      ['Nœuds / éléments (coupe)', `${(nx + 1) * (nz + 1)} / ${nx * nz}`], ['Écart max interpolé − exact', ML.fr(emax, champ === 'uz' ? 5 : 3) + (champ === 'uz' ? ' mm' : ' MPa'), emax < 1e-6 * Math.max(1, Math.abs(vmax)) ? 'g' : emax < 0.02 * Math.max(Math.abs(vmax), Math.abs(vmin)) ? 'g' : 'o', 'aux centres des sous-cellules']]);
    const msg = champ === 'sxx' ? 'σxx est linéaire en x et en z : l’interpolation bilinéaire la reproduit <b>exactement</b>, même avec un seul élément.'
      : champ === 'txz' ? (nz === 1 ? '<b>Un seul élément dans la hauteur</b> : les nœuds sont sur les peaux, où τxz = 0. Le visualisateur affiche un cisaillement nul partout, alors qu’il est maximal sur l’axe neutre !' : 'τxz est parabolique dans la hauteur : il faut plusieurs éléments dans l’épaisseur pour que l’interpolation linéaire s’en approche.')
        : champ === 'uz' ? 'La flèche est cubique en x : entre deux nœuds, l’interpolation linéaire la sous-estime légèrement. Réduisez le nombre d’éléments sur la longueur pour voir l’écart grandir.'
          : 'Von Mises n’est pas une fonction linéaire des contraintes : interpoler les valeurs nodales de Von Mises n’est pas équivalent à calculer Von Mises sur les contraintes interpolées.';
    read(msg);
  }
  cv.addEventListener('pointermove', e => {
    if (!G) return; const r = cv.getBoundingClientRect(), X = (e.clientX - r.left - G.ox) / G.sc + G.xmin;
    if (X < 0 || X > L) return;
    // position verticale ramenée sur la poutre non déformée (on retire la flèche amplifiée de la ligne moyenne)
    const Z = G.zmax - (e.clientY - r.top - G.oy) / G.sc - sol(X, 0).uz * S.amp;
    if (Math.abs(Z) > hh / 2) return; const s = sol(X, Z);
    read(`En x = ${ML.fr(X, 3)} m, z = ${ML.fr(Z * 1e3, 1)} mm : u_z = <b>${ML.fr(s.uz * 1e3, 4)} mm</b> · σxx = <b>${ML.fr(s.sxx / 1e6, 2)} MPa</b> · τxz = <b>${ML.fr(s.txz / 1e6, 3)} MPa</b> · Von Mises = <b>${ML.fr(s.vm / 1e6, 2)} MPa</b> (valeurs analytiques)`);
  });
  draw(); ML.onResize(draw);
};
