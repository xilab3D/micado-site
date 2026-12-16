/* Laboratoire : extrapolation de Richardson et GCI (mêmes formules que le notebook). */
ML.labs.richardson = el => {
  const { ctrl, view } = ML.panel(el, 'Votre propre étude de convergence',
    'Saisissez le facteur de raffinement, la taille du maillage fin, l’ordre théorique du schéma et les trois résultats obtenus : ordre apparent, valeur extrapolée et GCI se recalculent.', 'top');
  const S = { r: 1.5, h1: 2, pf: 1, V1: 785, V2: 780, V3: 772 };
  const go = ML.scheduler(draw);
  ML.slider(ctrl, { label: 'Facteur de raffinement r', min: 1.1, max: 3, step: 0.05, value: S.r, fmt: v => ML.fr(v, 2) }, v => { S.r = v; go(); });
  ML.slider(ctrl, { label: 'Taille du maillage fin h₁', min: 0.5, max: 10, step: 0.1, value: S.h1, fmt: v => ML.fr(v, 1), unit: 'mm' }, v => { S.h1 = v; go(); });
  ML.select(ctrl, 'Ordre théorique du schéma', [['1', 'p_f = 1 (premier ordre)'], ['2', 'p_f = 2 (second ordre)']], '1', v => { S.pf = +v; go(); });
  const num = (k, label) => {
    const i = ML.h('input', { type: 'number', step: 'any', value: S[k] });
    i.addEventListener('input', () => { const v = parseFloat(i.value.replace(',', '.')); if (Number.isFinite(v)) { S[k] = v; go(); } });
    ctrl.append(ML.h('label', { class: 'lab-num' }, label, i));
  };
  num('V1', 'V₁, maillage fin (MPa)'); num('V2', 'V₂, maillage modéré (MPa)'); num('V3', 'V₃, maillage grossier (MPa)');
  const two = ML.h('div', { class: 'lab-two' }); view.append(two);
  const c1 = ML.canvas(two, 0.72), c2 = ML.canvas(two, 0.72);
  const stats = ML.stats(view), note = ML.note(view);
  function draw() {
    const { r, h1, V1, V2, V3, pf } = S, h2 = h1 * r, h3 = h2 * r;
    const e32 = V3 - V2, e21 = V2 - V1, ratio = e32 / e21, mono = ratio > 0 && Number.isFinite(ratio);
    const p = Math.abs(Math.log(Math.abs(ratio))) / Math.log(r), rp = r ** p;
    const Vext = V1 + (V1 - V2) / (rp - 1), Vext32 = V2 + (V2 - V3) / (rp - 1);
    const ea21 = Math.abs((V1 - V2) / V1), ea32 = Math.abs((V2 - V3) / V2), eExt = Math.abs((Vext - V1) / Vext);
    // facteur de sécurité (Oberkampf & Roy) : ordre observé à moins de 10 % de l'ordre théorique ?
    const proche = Math.abs(p - pf) / pf <= 0.10, Fs = proche ? 1.25 : 3, pg = proche ? pf : Math.min(Math.max(0.5, p), pf);
    const G1 = Fs * Math.abs(V1 - V2) / (r ** pg - 1), G2 = Fs * Math.abs(V2 - V3) / (r ** pg - 1), g1 = G1 / Math.abs(V1) * 100, g2 = G2 / Math.abs(V2) * 100;
    const inv = [1 / h1, 1 / h2, 1 / h3], pad = (inv[0] - inv[2]) * 0.15;
    ML.plot(c1, {
      title: 'Variable d’intérêt en fonction de 1/h', xlabel: '1/h (mm⁻¹)', ylabel: 'Von Mises (MPa)', xmin: inv[2] - pad, xmax: inv[0] + pad * 2, legendLeft: V1 > V3,
      series: [
        { x: inv, y: [V1, V2, V3], points: true, label: 'Valeurs obtenues', color: '#007050' },
        { x: [inv[2] - pad, inv[0] + pad * 2], y: [Vext, Vext], label: 'Valeur extrapolée Ṽ', color: '#38587b', dash: [6, 4], hidden: !mono },
        { x: [inv[0], inv[0]], y: [V1 - G1, V1 + G1], label: 'V₁ ± GCI', color: '#7b4fb0', width: 5, hidden: !mono },
      ],
    });
    // GCI relatifs en barres
    const { x, w, h } = c2.prep(), m = { l: 50, r: 14, t: 26, b: 34 }, vmax = Math.max(6, mono ? g1 : 0, mono ? g2 : 0) * 1.18;
    const py = v => h - m.b - v / vmax * (h - m.t - m.b);
    x.fillStyle = '#012241'; x.font = '600 12px "Nunito Sans", sans-serif'; x.textAlign = 'center'; x.fillText('Indice de convergence GCI (% de Vᵢ)', w / 2, 16);
    x.strokeStyle = '#012241'; x.beginPath(); x.moveTo(m.l, m.t); x.lineTo(m.l, h - m.b); x.lineTo(w - m.r, h - m.b); x.stroke();
    [[5, '#e04b5f', 'acceptable'], [3, '#f0a03c', 'bonne'], [1, '#00a274', 'excellente']].forEach(([v, c, t]) => {
      x.strokeStyle = c; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(m.l, py(v)); x.lineTo(w - m.r, py(v)); x.stroke(); x.setLineDash([]);
      x.fillStyle = c; x.textAlign = 'right'; x.font = '11px "Nunito Sans", sans-serif'; x.fillText(`${v} % (qualité ${t})`, w - m.r - 2, py(v) - 4);
    });
    x.font = '11px "Nunito Sans", sans-serif'; x.fillStyle = '#4b5d72'; x.textAlign = 'right';
    [0, vmax / 2, vmax].forEach(v => x.fillText(ML.fr(v, 1), m.l - 6, py(v) + 4));
    const bw = (w - m.l - m.r) / 5;
    [['maillage modéré', g2], ['maillage fin', g1]].forEach(([t, v], i) => {
      const X = m.l + bw * (0.75 + i * 2.2), ok = mono && Number.isFinite(v); x.fillStyle = '#7b4fb0'; if (ok) x.fillRect(X, py(v), bw, h - m.b - py(v));
      x.fillStyle = '#012241'; x.textAlign = 'center'; x.font = '600 12px "Nunito Sans", sans-serif'; x.fillText(t, X + bw / 2, h - m.b + 16); if (ok) x.fillText(ML.fr(v, 2) + ' %', X + bw / 2, py(v) - 6);
    });
    const cl = g => g < 3 ? 'g' : g < 5 ? 'o' : 'r';
    stats([
      ['h₂ / h₃', `${ML.fr(h2, 2)} / ${ML.fr(h3, 2)}`, '', 'mm'],
      ['Ordre apparent p', mono ? ML.fr(p, 3) : '–', mono && proche ? 'g' : 'o', `théorique : ${pf}`],
      ['Valeur extrapolée Ṽ', mono ? ML.fr(Vext, 1) + ' MPa' : '–', '', 'V₁ + (V₁ − V₂)/(rᵖ − 1)'],
      ['Écarts e₂₁ / e₃₂', `${ML.fr(ea21 * 100, 2)} % / ${ML.fr(ea32 * 100, 2)} %`],
      ['Écart V₁ / Ṽ', mono ? ML.fr(eExt * 100, 2) + ' %' : '–'],
      ['Facteur de sécurité Fs', mono ? ML.fr(Fs, 2) : '–', mono && proche ? 'g' : 'o', mono ? `ordre retenu : ${ML.fr(pg, 2)}` : ''],
      ['GCI maillage fin', mono ? `${ML.fr(G1, 1)} MPa` : '–', mono ? cl(g1) : '', mono ? `${ML.fr(g1, 2)} % de V₁` : ''],
      ['GCI maillage modéré', mono ? `${ML.fr(G2, 1)} MPa` : '–', mono ? cl(g2) : '', mono ? `${ML.fr(g2, 2)} % de V₂` : ''],
    ]);
    void Vext32;
    note(!mono ? '<b>Convergence oscillante ou non monotone</b> : les écarts V₃ − V₂ et V₂ − V₁ n’ont pas le même signe (ou l’un est nul). Une des hypothèses de l’extrapolation de Richardson n’est pas vérifiée : il faut raffiner davantage ou revoir les maillages.'
      : proche ? `<b>Ordre observé p = ${ML.fr(p, 2)}, à moins de 10 % de l’ordre théorique ${pf}</b> : le régime asymptotique est atteint, on prend Fs = 1,25. Valeur extrapolée Ṽ ≈ ${ML.fr(Vext, 1)} MPa ; la valeur du maillage fin est connue à ± ${ML.fr(G1, 1)} MPa (${ML.fr(g1, 2)} %).`
        : `<b>Ordre observé p = ${ML.fr(p, 2)}, à ${ML.fr(Math.abs(p - pf) / pf * 100, 0)} % de l’ordre théorique ${pf}</b> : au-delà de 10 %, on prend le facteur prudent Fs = 3 et l’ordre est borné à ${ML.fr(pg, 2)}. ${p < 0.5 || p > 2.6 ? 'Le régime asymptotique n’est probablement pas atteint : raffinez encore.' : `Valeur extrapolée Ṽ ≈ ${ML.fr(Vext, 1)} MPa ; incertitude numérique sur le maillage fin : ± ${ML.fr(G1, 1)} MPa (${ML.fr(g1, 2)} %).`}`);
  }
  draw(); ML.onResize(draw);
};
