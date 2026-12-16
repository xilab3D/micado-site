/* Laboratoires PINN : solution exacte de la chaleur 1D, mini-PINN chaleur, régression (jeu de données DeepXDE)
   et PINN de Poisson. Les réseaux sont entraînés dans le navigateur avec ML.Net (nn.js). */
(() => {
  const PI = Math.PI;
  /* Boucle d'entraînement : enchaîne des pas pendant ~16 ms, redessine, recommence */
  function runner(step, frame) {
    let on = false, timer, lastDraw = 0;
    const loop = () => {
      if (!on) return; const t0 = performance.now();
      do { if (step() === false) { on = false; break; } } while (performance.now() - t0 < 16);
      if (!on || performance.now() - lastDraw > 90) { frame(); lastDraw = performance.now(); }
      if (on) timer = setTimeout(loop, 0);
    };
    return { start() { if (!on) { on = true; loop(); } }, stop() { on = false; clearTimeout(timer); frame(); }, halt() { on = false; clearTimeout(timer); }, get on() { return on; } };
  }
  function History(keys) {
    const h = { it: [], rec: 1, keys };
    keys.forEach(k => { h[k] = []; });
    h.push = (it, vals) => {
      if (it % h.rec) return; h.it.push(it); keys.forEach((k, i) => h[k].push(vals[i]));
      if (h.it.length > 600) { ['it', ...keys].forEach(k => { h[k] = h[k].filter((_, i) => i % 2 === 0); }); h.rec *= 2; }
    };
    return h;
  }
  const lrOptions = [['0.0001', '10⁻⁴'], ['0.001', '10⁻³ (notebook)'], ['0.003', '3·10⁻³'], ['0.01', '10⁻²']];
  const sizes = (nin, layers, width) => [nin, ...Array(layers).fill(width), 1];
  const speedo = () => { let t = performance.now(), n = 0, v = 0; return it => { const now = performance.now(); if (now - t > 400) { v = (it - n) / (now - t) * 1000; t = now; n = it; } return v; }; };

  /* ---------- Solution exacte de l'équation de la chaleur ---------- */
  ML.labs['chaleur-exacte'] = el => {
    const { ctrl, view } = ML.panel(el, 'La solution analytique, notre étalon', 'u(x, t) = sin(πx/L) · exp(−α(π/L)²t). Faites varier la diffusivité α et le temps t : le profil garde sa forme et s’écrase d’autant plus vite que α est grand.');
    const S = { alpha: 0.1, t: 0.25 };
    const go = ML.scheduler(draw);
    ML.slider(ctrl, { label: 'Diffusivité α', min: 0.02, max: 0.5, step: 0.01, value: S.alpha, fmt: v => ML.fr(v, 2) }, v => { S.alpha = v; go(); });
    const st = ML.slider(ctrl, { label: 'Temps t', min: 0, max: 1, step: 0.01, value: S.t, fmt: v => ML.fr(v, 2) }, v => { S.t = v; go(); });
    let anim = null;
    const btn = ML.button(ctrl, '▶ Animer', () => {
      if (anim) { clearInterval(anim); anim = null; btn.textContent = '▶ Animer'; return; }
      S.t = 0; btn.textContent = '⏸ Arrêter';
      anim = setInterval(() => { S.t = Math.min(1, S.t + 0.01); st.set(S.t); draw(); if (S.t >= 1) { clearInterval(anim); anim = null; btn.textContent = '▶ Animer'; } }, 40);
    });
    const two = ML.h('div', { class: 'lab-two' }); view.append(two);
    const c1 = ML.canvas(two, 0.8), c2 = ML.canvas(two, 0.8), stats = ML.stats(view);
    const u = (x, t) => Math.sin(PI * x) * Math.exp(-S.alpha * PI * PI * t);
    function draw() {
      const X = ML.linspace(0, 1, 120);
      ML.plot(c1, { title: `Profil de température à t = ${ML.fr(S.t, 2)}`, xlabel: 'x', ylabel: 'u(x, t)', ymin: 0, ymax: 1.05, series: [
        { x: X, y: X.map(x => u(x, 0)), label: 'condition initiale', color: '#b8c2cc', dash: [5, 4] },
        { x: X, y: X.map(x => u(x, S.t)), label: 'u(x, t)', color: '#e04b5f', width: 3 }] });
      const { x, w, h } = c2.prep(), m = { l: 46, r: 62, t: 26, b: 40 }, W = w - m.l - m.r, H = h - m.t - m.b, N = 80;
      ML.heat(x, m.l, m.t, W, H, N, N, (i, j) => u(i / (N - 1), j / (N - 1)), 'inferno', 0, 1);
      x.strokeStyle = '#012241'; x.strokeRect(m.l, m.t, W, H);
      const yt = m.t + H - S.t * H; x.strokeStyle = '#fff'; x.lineWidth = 2; x.setLineDash([6, 4]); x.beginPath(); x.moveTo(m.l, yt); x.lineTo(m.l + W, yt); x.stroke(); x.setLineDash([]);
      x.fillStyle = '#012241'; x.font = '600 12px "Nunito Sans"'; x.textAlign = 'center'; x.fillText('Carte u(x, t)', m.l + W / 2, 16); x.fillText('x', m.l + W / 2, h - 8);
      x.save(); x.translate(14, m.t + H / 2); x.rotate(-PI / 2); x.fillText('t', 0, 0); x.restore();
      x.font = '11px "Nunito Sans"'; x.fillStyle = '#4b5d72'; ['0', '1'].forEach((t, i) => { x.fillText(t, m.l + i * W, m.t + H + 14); x.textAlign = 'right'; x.fillText(t, m.l - 5, m.t + H - i * H + 4); x.textAlign = 'center'; });
      ML.colorbar(x, w - m.r + 10, m.t, 12, H, 'inferno', 0, 1, '', v => ML.fr(v, 1));
      stats([['Amplitude max à t', ML.fr(Math.exp(-S.alpha * PI * PI * S.t), 3), '', 'exp(−απ²t)'], ['Temps de demi-décroissance', ML.fr(Math.log(2) / (S.alpha * PI * PI), 3), '', 'ln 2 / (απ²)'], ['Résidu de l’EDP', '0', 'g', 'solution exacte']]);
    }
    draw(); ML.onResize(draw);
  };

  /* ---------- Mini-PINN : équation de la chaleur ---------- */
  ML.labs['pinn-chaleur'] = el => {
    const { ctrl, view } = ML.panel(el, 'Entraînez votre propre PINN', 'Un petit réseau (tanh) apprend u(x, t) sans aucune donnée de solution : seulement le résidu de l’EDP aux points de collocation, la condition initiale et les conditions aux limites. Tout le calcul, dérivées comprises, se fait dans votre navigateur.');
    const S = { alpha: 0.1, npde: 300, width: 20, layers: 2, lr: 0.003, seed: 1, pts: true };
    ML.slider(ctrl, { label: 'Diffusivité α', min: 0.05, max: 0.3, step: 0.01, value: S.alpha, fmt: v => ML.fr(v, 2) }, v => { S.alpha = v; reset(); });
    ML.slider(ctrl, { label: 'Points de collocation (EDP)', min: 50, max: 800, step: 50, value: S.npde }, v => { S.npde = v; reset(); });
    ML.slider(ctrl, { label: 'Couches cachées', min: 1, max: 3, value: S.layers }, v => { S.layers = v; reset(); });
    ML.slider(ctrl, { label: 'Neurones par couche', min: 4, max: 32, step: 2, value: S.width }, v => { S.width = v; reset(); });
    ML.select(ctrl, 'Taux d’apprentissage', lrOptions, String(S.lr), v => { S.lr = +v; });
    ML.check(ctrl, 'Afficher les points de collocation', true, v => { S.pts = v; draw(); });
    const bt = ML.button(ctrl, '▶ Entraîner', () => R.on ? R.stop() : R.start());
    ML.button(ctrl, 'Réinitialiser (nouveaux poids)', () => { S.seed++; reset(); }, 'btn small ghost');
    const cm = ML.canvas(view, 0.4), two = ML.h('div', { class: 'lab-two' }); view.append(two);
    const c1 = ML.canvas(two, 0.78), c2 = ML.canvas(two, 0.78), stats = ML.stats(view), note = ML.note(view);
    let net, pde, ic, bc, hist, it, last, spd;
    const exact = (x, t) => Math.sin(PI * x) * Math.exp(-S.alpha * PI * PI * t);
    function reset() {
      R.halt(); const rnd = ML.rng(100 + S.seed);
      net = new ML.Net(sizes(2, S.layers, S.width), { seed: S.seed });
      pde = Array.from({ length: S.npde }, () => [rnd(), rnd()]); ic = Array.from({ length: 60 }, () => rnd()); bc = Array.from({ length: 40 }, () => rnd());
      hist = History(['total', 'pde', 'ic', 'bc']); it = 0; last = null; spd = speedo(); draw();
      note(`Réseau ${net.sizes.join(' – ')} : ${net.nParams} paramètres (le notebook en utilise 3 297 avec PyTorch). ${S.npde} points pour l’EDP, 60 pour la condition initiale, 2 × 40 pour les bords.`);
    }
    function step() {
      net.zeroGrad(); let lp = 0, li = 0, lb = 0; const a = S.alpha, np = pde.length;
      for (let k = 0; k < np; k++) { const o = net.forward(pde[k], 0, 1), r = o.ut - a * o.uxx; lp += r * r; net.backward(0, 0, -a * 2 * r / np, 2 * r / np); }
      for (const x of ic) { const r = net.forward([x, 0]).u - Math.sin(PI * x); li += r * r; net.backward(2 * r / ic.length); }
      for (const t of bc) for (const x of [0, 1]) { const u = net.forward([x, t]).u; lb += u * u; net.backward(2 * u / bc.length); }
      net.step(S.lr); it++;
      last = [lp / np + li / ic.length + lb / bc.length, lp / np, li / ic.length, lb / bc.length]; hist.push(it, last);
      return it % 5000 !== 0;
    }
    function draw() {
      bt.textContent = R && R.on ? '⏸ Pause' : it ? '▶ Continuer' : '▶ Entraîner';
      // cartes : exacte, PINN, erreur
      const { x, w, h } = cm.prep(), N = 50, gap = 16, cbw = 50, W = (w - 2 * gap - cbw - 10) / 3, H = h - 46, Y = 24;
      const grid = new Float64Array(N * N); let e2 = 0, n2 = 0, emax = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const X = i / (N - 1), T = j / (N - 1), v = net.value([X, T]), ex = exact(X, T); grid[j * N + i] = v; e2 += (v - ex) ** 2; n2 += ex * ex; emax = Math.max(emax, Math.abs(v - ex)); }
      const escale = Math.max(0.02, emax);
      [['Solution exacte', (i, j) => exact(i / (N - 1), j / (N - 1)), 'inferno', 0, 1], ['Prédiction du PINN', (i, j) => grid[j * N + i], 'inferno', 0, 1], [`Erreur absolue (max ${ML.fr(emax, 3)})`, (i, j) => Math.abs(grid[j * N + i] - exact(i / (N - 1), j / (N - 1))), 'viridis', 0, escale]].forEach(([t, f, map, a, b], k) => {
        const X0 = 10 + k * (W + gap); ML.heat(x, X0, Y, W, H, N, N, f, map, a, b);
        x.strokeStyle = '#012241'; x.lineWidth = 1; x.strokeRect(X0, Y, W, H); x.fillStyle = '#012241'; x.font = '600 12px "Nunito Sans"'; x.textAlign = 'center'; x.fillText(t, X0 + W / 2, 15);
        x.font = '11px "Nunito Sans"'; x.fillStyle = '#4b5d72'; x.fillText('x →', X0 + W / 2, Y + H + 14);
        if (k === 1 && S.pts) {
          x.fillStyle = 'rgba(255,255,255,.4)'; pde.forEach(p => x.fillRect(X0 + p[0] * W - 0.7, Y + H - p[1] * H - 0.7, 1.4, 1.4));
          x.fillStyle = '#00e0a0'; ic.forEach(v => x.fillRect(X0 + v * W - 1.5, Y + H - 3, 3, 3));
          x.fillStyle = '#7fd0ff'; bc.forEach(v => { x.fillRect(X0, Y + H - v * H - 1.5, 3, 3); x.fillRect(X0 + W - 3, Y + H - v * H - 1.5, 3, 3); });
        }
      });
      x.save(); x.translate(8, Y + H / 2); x.rotate(-PI / 2); x.fillStyle = '#4b5d72'; x.font = '11px "Nunito Sans"'; x.textAlign = 'center'; x.fillText('t →', 0, 0); x.restore();
      ML.colorbar(x, w - cbw, Y, 10, H, 'inferno', 0, 1, '', v => ML.fr(v, 1));
      // coupes
      const X = ML.linspace(0, 1, 60), times = [0, 0.25, 0.5, 1], cols = ['#012241', '#38587b', '#007050', '#e04b5f'];
      ML.plot(c1, { title: 'Coupes : PINN (traits pleins) et exacte (pointillés)', xlabel: 'x', ylabel: 'u(x, t)', ymin: -0.1, ymax: 1.75, series: times.flatMap((t, k) => [
        { x: X, y: X.map(v => exact(v, t)), color: cols[k], dash: [4, 4], width: 1.4 }, { x: X, y: X.map(v => net.value([v, t])), color: cols[k], label: 't = ' + ML.fr(t, 2), width: 2.4 }]) });
      if (hist.it.length > 1) ML.plot(c2, { title: 'Évolution de la perte', xlabel: 'itération', ylabel: 'perte', logy: true, series: [
        { x: hist.it, y: hist.total, label: 'totale', color: '#012241', width: 2.4 }, { x: hist.it, y: hist.pde, label: 'EDP', color: '#e04b5f', width: 1.4 }, { x: hist.it, y: hist.ic, label: 'cond. initiale', color: '#007050', width: 1.4 }, { x: hist.it, y: hist.bc, label: 'bords', color: '#38587b', width: 1.4 }] });
      else { const p = c2.prep(); p.x.fillStyle = '#4b5d72'; p.x.textAlign = 'center'; p.x.fillText('La courbe de perte apparaîtra pendant l’entraînement.', p.w / 2, p.h / 2); }
      const rel = Math.sqrt(e2 / n2) * 100;
      stats([['Itération', String(it)], ['Perte totale', last ? ML.sci(last[0]) : '–'], ['Erreur L² relative', ML.fr(rel, 2) + ' %', rel < 1 ? 'g' : rel < 5 ? 'o' : 'r', 'notebook : 0,20 %'], ['Erreur max absolue', ML.fr(emax, 4)], ['Vitesse', R && R.on ? ML.fr(spd(it), 0) + ' it/s' : '–']]);
      if (it && it % 5000 === 0 && !(R && R.on)) note(`<b>${it} itérations</b> (comme les ${it === 5000 ? '5 000 époques' : 'époques'} du notebook). Erreur L² relative : ${ML.fr(rel, 2)} %. Le PINN a retrouvé la solution sans jamais la voir : il n’a « vu » que l’équation et les conditions initiale et aux limites.`);
    }
    const R = runner(step, draw);
    reset(); ML.onResize(draw);
  };

  /* ---------- Régression : apprendre une fonction depuis un jeu de données ---------- */
  ML.labs.regression = el => {
    const D = ML.data && ML.data.deepxde;
    const { ctrl, view } = ML.panel(el, 'Le même apprentissage, dans votre navigateur', 'Le réseau apprend y = f(x) à partir des 258 points d’entraînement (les 512 points de test servent à mesurer l’erreur). Essayez les exercices du notebook : capacité du réseau, activation, taux d’apprentissage, standardisation.');
    if (!D) { view.textContent = 'Jeu de données introuvable.'; return; }
    const S = { layers: 3, width: 30, act: 'tanh', lr: 0.003, std: true, seed: 1 };
    ML.slider(ctrl, { label: 'Couches cachées', min: 1, max: 4, value: S.layers }, v => { S.layers = v; reset(); });
    ML.slider(ctrl, { label: 'Neurones par couche', min: 5, max: 60, step: 5, value: S.width }, v => { S.width = v; reset(); });
    ML.select(ctrl, 'Activation', [['tanh', 'tanh'], ['sin', 'sin'], ['relu', 'ReLU']], S.act, v => { S.act = v; reset(); });
    ML.select(ctrl, 'Taux d’apprentissage', lrOptions, String(S.lr), v => { S.lr = +v; });
    ML.check(ctrl, 'Standardiser les entrées', true, v => { S.std = v; reset(); });
    const bt = ML.button(ctrl, '▶ Entraîner', () => R.on ? R.stop() : R.start());
    ML.button(ctrl, 'Réinitialiser (nouveaux poids)', () => { S.seed++; reset(); }, 'btn small ghost');
    const c1 = ML.canvas(view, 0.5), c2 = ML.canvas(view, 0.34), stats = ML.stats(view), note = ML.note(view);
    const n = D.train.length, mx = D.train.reduce((s, p) => s + p[0], 0) / n, sx = Math.sqrt(D.train.reduce((s, p) => s + (p[0] - mx) ** 2, 0) / n);
    const xmin = Math.min(...D.train.map(p => p[0])), xmax = Math.max(...D.train.map(p => p[0]));
    let net, hist, it, last, spd, tx, sx_;
    const sc = x => S.std ? (x - mx) / sx : x;
    function reset() {
      R.halt(); net = new ML.Net(sizes(1, S.layers, S.width), { seed: S.seed, act: S.act });
      tx = D.train.map(p => sc(p[0])); sx_ = D.test.map(p => sc(p[0])); hist = History(['train', 'test']); hist.rec = 20; it = 0; last = null; spd = speedo(); draw();
      note(`Réseau ${net.sizes.join(' – ')} (${net.nParams} paramètres), optimiseur Adam. Le notebook utilise 1 – 50 – 50 – 50 – 1 pendant 50 000 itérations.`);
    }
    function testLoss() { let a = 0, b = 0; D.test.forEach((p, k) => { const e = net.value([sx_[k]]) - p[1]; a += e * e; b += p[1] * p[1]; }); return [a / D.test.length, Math.sqrt(a / b)]; }
    function step() {
      net.zeroGrad(); let L = 0;
      for (let k = 0; k < n; k++) { const r = net.forward([tx[k]]).u - D.train[k][1]; L += r * r; net.backward(2 * r / n); }
      net.step(S.lr); it++; last = L / n;
      if (it % hist.rec === 0) hist.push(it, [last, testLoss()[0]]);
      return it % 50000 !== 0 && Number.isFinite(last);
    }
    function draw() {
      bt.textContent = R && R.on ? '⏸ Pause' : it ? '▶ Continuer' : '▶ Entraîner';
      const X = ML.linspace(xmin, xmax, 400);
      ML.plot(c1, { xlabel: 'x', ylabel: 'y', ymin: -0.4, ymax: 1.4, legendLeft: true, series: [
        { x: D.test.map(p => p[0]), y: D.test.map(p => p[1]), line: false, points: true, r: 1.6, color: '#c9b8d8', label: 'test (512)' },
        { x: D.train.map(p => p[0]), y: D.train.map(p => p[1]), line: false, points: true, r: 2.6, color: '#38587b', label: 'entraînement (258)' },
        { x: X, y: X.map(v => net.value([sc(v)])), color: '#e04b5f', width: 2.6, label: 'réseau' }] });
      if (hist.it.length > 1) ML.plot(c2, { xlabel: 'itération', ylabel: 'perte (MSE)', logy: true, series: [{ x: hist.it, y: hist.train, label: 'entraînement', color: '#38587b' }, { x: hist.it, y: hist.test, label: 'test', color: '#e04b5f' }] });
      else { const p = c2.prep(); p.x.fillStyle = '#4b5d72'; p.x.textAlign = 'center'; p.x.fillText('La courbe de perte apparaîtra pendant l’entraînement.', p.w / 2, p.h / 2); }
      const [tl, rel] = testLoss();
      stats([['Itération', String(it)], ['Perte entraînement', last === null ? '–' : ML.sci(last)], ['Perte test', ML.sci(tl)], ['Erreur L² relative (test)', ML.fr(rel * 100, 1) + ' %', rel < 0.05 ? 'g' : rel < 0.11 ? 'o' : 'r', 'notebook : 4,0 %'], ['Vitesse', R && R.on ? ML.fr(spd(it), 0) + ' it/s' : '–']]);
      if (it > 0) note(!Number.isFinite(last) ? '<b>L’entraînement a divergé</b> : taux d’apprentissage trop grand. Réinitialisez avec un taux plus petit.'
        : last > 4e-3 && it > 3000 ? `<b>Plateau</b> : la perte stagne vers 5·10⁻³. Le réseau a appris la « marche » en x = 100 mais pas encore les oscillations. Dans le notebook aussi, il faut environ 20 000 itérations avant que la perte ne décroche : laissez tourner.`
          : last <= 4e-3 && last > 2e-4 ? '<b>La perte décroche</b> : le réseau commence à capturer les oscillations de part et d’autre de la marche.'
            : last <= 2e-4 ? '<b>Les oscillations sont apprises.</b> L’écart qui reste entre perte d’entraînement et perte de test mesure la généralisation, surtout autour de la discontinuité.'
              : 'Début de l’apprentissage : le réseau cale d’abord la forme générale (les deux paliers).');
    }
    const R = runner(step, draw);
    reset(); ML.onResize(draw);
  };

  /* ---------- PINN de Poisson : −u'' = f(x), u(0) = u(1) = 0 ---------- */
  ML.labs['pinn-poisson'] = el => {
    const SRC = {
      sin: { nom: 'f(x) = π² sin(πx)', f: x => PI * PI * Math.sin(PI * x), u: x => Math.sin(PI * x), sol: 'u = sin(πx)' },
      exp: { nom: 'f(x) = eˣ', f: x => Math.exp(x), u: x => -Math.exp(x) + (Math.E - 1) * x + 1, sol: 'u = −eˣ + (e − 1)x + 1' },
      un: { nom: 'f(x) = 1', f: () => 1, u: x => x * (1 - x) / 2, sol: 'u = x(1 − x)/2' },
    };
    const { ctrl, view } = ML.panel(el, 'Un vrai PINN, sans aucune donnée', 'Le réseau n’a aucune mesure de u : il minimise le résidu u″ + f(x) aux points de collocation et l’écart aux deux conditions aux bords. Changez le nombre de points et le terme source (exercices 6 et 7 du notebook).');
    const S = { src: 'sin', n: 16, width: 20, layers: 2, lr: 0.003, seed: 1 };
    ML.select(ctrl, 'Terme source', Object.entries(SRC).map(([k, s]) => [k, s.nom]), S.src, v => { S.src = v; reset(); });
    ML.slider(ctrl, { label: 'Points de collocation', min: 2, max: 64, value: S.n }, v => { S.n = v; reset(); });
    ML.slider(ctrl, { label: 'Couches cachées', min: 1, max: 3, value: S.layers }, v => { S.layers = v; reset(); });
    ML.slider(ctrl, { label: 'Neurones par couche', min: 4, max: 50, step: 2, value: S.width }, v => { S.width = v; reset(); });
    ML.select(ctrl, 'Taux d’apprentissage', lrOptions, String(S.lr), v => { S.lr = +v; });
    const bt = ML.button(ctrl, '▶ Entraîner', () => R.on ? R.stop() : R.start());
    ML.button(ctrl, 'Réinitialiser (nouveaux poids)', () => { S.seed++; reset(); }, 'btn small ghost');
    const two = ML.h('div', { class: 'lab-two' }); view.append(two);
    const c1 = ML.canvas(two, 0.8), c2 = ML.canvas(two, 0.8), stats = ML.stats(view), note = ML.note(view);
    let net, xs, hist, it, last, spd;
    function reset() {
      R.halt(); net = new ML.Net(sizes(1, S.layers, S.width), { seed: S.seed });
      xs = Array.from({ length: S.n }, (_, i) => (i + 0.5) / S.n); hist = History(['pde', 'bc']); it = 0; last = null; spd = speedo(); draw();
      note(`Solution analytique pour vérifier : ${SRC[S.src].sol}. Réseau ${net.sizes.join(' – ')} (${net.nParams} paramètres), ${S.n} points de collocation et 2 points au bord.`);
    }
    function step() {
      const f = SRC[S.src].f, n = xs.length; net.zeroGrad(); let lp = 0, lb = 0;
      for (const x of xs) { const r = net.forward([x], 0).uxx + f(x); lp += r * r; net.backward(0, 0, 2 * r / n); }
      for (const x of [0, 1]) { const u = net.forward([x]).u; lb += u * u; net.backward(2 * u / 2); }
      net.step(S.lr); it++; last = [lp / n, lb / 2]; hist.push(it, last);
      return it % 10000 !== 0;
    }
    function draw() {
      bt.textContent = R && R.on ? '⏸ Pause' : it ? '▶ Continuer' : '▶ Entraîner';
      const s = SRC[S.src], X = ML.linspace(0, 1, 101), U = X.map(s.u), P = X.map(v => net.value([v])), top = Math.max(...U) * 1.25;
      ML.plot(c1, { title: 'Solution : PINN et analytique', xlabel: 'x', ylabel: 'u(x)', ymin: -0.15 * top, ymax: top, series: [
        { x: X, y: U, label: 'analytique', color: '#012241', dash: [6, 4], width: 1.8 }, { x: X, y: P, label: 'PINN', color: '#007050', width: 2.8 },
        { x: xs, y: xs.map(() => 0), line: false, points: true, r: 3, color: '#f0a03c', label: 'collocation' }, { x: [0, 1], y: [0, 0], line: false, points: true, r: 5, color: '#e04b5f', label: 'bords' }] });
      if (hist.it.length > 1) ML.plot(c2, { title: 'Évolution des pertes', xlabel: 'itération', ylabel: 'perte', logy: true, series: [{ x: hist.it, y: hist.pde, label: 'résidu EDP', color: '#e04b5f' }, { x: hist.it, y: hist.bc, label: 'conditions aux bords', color: '#38587b' }] });
      else { const p = c2.prep(); p.x.fillStyle = '#4b5d72'; p.x.textAlign = 'center'; p.x.fillText('Les pertes apparaîtront pendant l’entraînement.', p.w / 2, p.h / 2); }
      let a = 0, b = 0; X.forEach((v, i) => { a += (P[i] - U[i]) ** 2; b += U[i] ** 2; }); const rel = Math.sqrt(a / b);
      stats([['Itération', String(it)], ['Perte EDP', last ? ML.sci(last[0]) : '–'], ['Perte bords', last ? ML.sci(last[1]) : '–'], ['Erreur L² relative', ML.sci(rel), rel < 0.01 ? 'g' : rel < 0.1 ? 'o' : 'r', 'notebook : 1,4·10⁻⁴'], ['Vitesse', R && R.on ? ML.fr(spd(it), 0) + ' it/s' : '–']]);
      if (it && it % 10000 === 0 && !(R && R.on)) note(`<b>${it} itérations</b>, comme dans le notebook. Erreur L² relative : ${ML.sci(rel)}.${S.n <= 3 ? ' Avec si peu de points de collocation, l’équation n’est imposée qu’en quelques endroits : la solution peut être fausse entre les points.' : ''}`);
    }
    const R = runner(step, draw);
    reset(); ML.onResize(draw);
  };
})();
