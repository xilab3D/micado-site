/* Petit réseau de neurones dense, écrit à la main pour les laboratoires PINN.
   - propagation avant avec dérivées par rapport aux entrées : u, ∂u/∂x, ∂²u/∂x² (une direction « x »)
     et ∂u/∂t (une direction « t »), calculées exactement, comme le fait la différentiation automatique ;
   - rétropropagation de ces quatre quantités pour obtenir le gradient de la perte par rapport aux poids ;
   - optimiseur Adam.
   Une seule sortie. Activations : tanh, sin, relu. */
(() => {
  const ML = (typeof window !== 'undefined' ? window : globalThis).ML;

  class Net {
    constructor(sizes, { seed = 1, act = 'tanh' } = {}) {
      this.sizes = sizes; this.L = sizes.length - 1; this.act = act; this.t = 0;
      const rnd = ML.rng(seed);
      const gauss = () => { let u = 0; while (u === 0) u = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd()); };
      const F = n => new Float64Array(n);
      this.W = []; this.b = []; this.gW = []; this.gb = []; this.mW = []; this.vW = []; this.mb = []; this.vb = [];
      this.d1 = []; this.d2 = []; this.d3 = []; this.zx = []; this.zxx = []; this.zt = [];
      for (let l = 0; l < this.L; l++) {
        const nin = sizes[l], nout = sizes[l + 1], std = Math.sqrt(2 / (nin + nout)); // Glorot normal
        const W = F(nin * nout); for (let i = 0; i < W.length; i++) W[i] = gauss() * std;
        this.W.push(W); this.b.push(F(nout)); this.gW.push(F(nin * nout)); this.gb.push(F(nout));
        this.mW.push(F(nin * nout)); this.vW.push(F(nin * nout)); this.mb.push(F(nout)); this.vb.push(F(nout));
        this.d1.push(F(nout)); this.d2.push(F(nout)); this.d3.push(F(nout)); this.zx.push(F(nout)); this.zxx.push(F(nout)); this.zt.push(F(nout));
      }
      this.a = sizes.map(F); this.ax = sizes.map(F); this.axx = sizes.map(F); this.at = sizes.map(F);
      this.A = sizes.map(F); this.Ax = sizes.map(F); this.Axx = sizes.map(F); this.At = sizes.map(F);
      this.out = { u: 0, ux: 0, uxx: 0, ut: 0 };
    }
    get nParams() { return this.W.reduce((s, w, l) => s + w.length + this.b[l].length, 0); }

    /* inp : tableau des entrées ; ix : indice de l'entrée « x » à dériver deux fois (-1 = aucune) ; it : indice de l'entrée « t » (-1 = aucune) */
    forward(inp, ix = -1, it = -1) {
      const { sizes, L } = this, X = ix >= 0, T = it >= 0, act = this.act; this.X = X; this.T = T;
      const a0 = this.a[0], ax0 = this.ax[0], axx0 = this.axx[0], at0 = this.at[0];
      for (let i = 0; i < sizes[0]; i++) { a0[i] = inp[i]; ax0[i] = i === ix ? 1 : 0; axx0[i] = 0; at0[i] = i === it ? 1 : 0; }
      for (let l = 0; l < L; l++) {
        const nin = sizes[l], nout = sizes[l + 1], W = this.W[l], b = this.b[l], hidden = l < L - 1;
        const a = this.a[l], ax = this.ax[l], axx = this.axx[l], at = this.at[l];
        const o = this.a[l + 1], ox = this.ax[l + 1], oxx = this.axx[l + 1], ot = this.at[l + 1];
        const D1 = this.d1[l], D2 = this.d2[l], D3 = this.d3[l], ZX = this.zx[l], ZXX = this.zxx[l], ZT = this.zt[l];
        for (let j = 0, k = 0; j < nout; j++) {
          let z = b[j], zx = 0, zxx = 0, zt = 0;
          if (T) for (let i = 0; i < nin; i++, k++) { const w = W[k]; z += w * a[i]; zx += w * ax[i]; zxx += w * axx[i]; zt += w * at[i]; }
          else if (X) for (let i = 0; i < nin; i++, k++) { const w = W[k]; z += w * a[i]; zx += w * ax[i]; zxx += w * axx[i]; }
          else for (let i = 0; i < nin; i++, k++) z += W[k] * a[i];
          if (hidden) {
            let s, d1, d2, d3;
            if (act === 'tanh') { s = Math.tanh(z); d1 = 1 - s * s; d2 = -2 * s * d1; d3 = d1 * (4 * s * s - 2 * d1); }
            else if (act === 'sin') { s = Math.sin(z); d1 = Math.cos(z); d2 = -s; d3 = -d1; }
            else { s = z > 0 ? z : 0; d1 = z > 0 ? 1 : 0; d2 = 0; d3 = 0; }
            o[j] = s; D1[j] = d1;
            if (X) { D2[j] = d2; D3[j] = d3; ZX[j] = zx; ZXX[j] = zxx; ox[j] = d1 * zx; oxx[j] = d2 * zx * zx + d1 * zxx; }
            if (T) { D2[j] = d2; ZT[j] = zt; ot[j] = d1 * zt; }
          } else { o[j] = z; ox[j] = zx; oxx[j] = zxx; ot[j] = zt; }
        }
      }
      const r = this.out; r.u = this.a[L][0]; r.ux = this.ax[L][0]; r.uxx = this.axx[L][0]; r.ut = this.at[L][0];
      return r;
    }
    /* Valeur seule (sans dérivées), pour l'affichage */
    value(inp) { return this.forward(inp).u; }

    /* Accumule le gradient : gu = ∂perte/∂u, gux = ∂perte/∂(∂u/∂x), guxx = ∂perte/∂(∂²u/∂x²), gut = ∂perte/∂(∂u/∂t).
       À appeler juste après forward() sur le même point. */
    backward(gu, gux = 0, guxx = 0, gut = 0) {
      const { sizes, L, X, T } = this;
      this.A[L][0] = gu; this.Ax[L][0] = gux; this.Axx[L][0] = guxx; this.At[L][0] = gut;
      for (let l = L - 1; l >= 0; l--) {
        const nin = sizes[l], nout = sizes[l + 1], W = this.W[l], gW = this.gW[l], gb = this.gb[l], hidden = l < L - 1;
        const a = this.a[l], ax = this.ax[l], axx = this.axx[l], at = this.at[l];
        const Ao = this.A[l + 1], Axo = this.Ax[l + 1], Axxo = this.Axx[l + 1], Ato = this.At[l + 1];
        const Ai = this.A[l], Axi = this.Ax[l], Axxi = this.Axx[l], Ati = this.At[l];
        const D1 = this.d1[l], D2 = this.d2[l], D3 = this.d3[l], ZX = this.zx[l], ZXX = this.zxx[l], ZT = this.zt[l];
        if (l > 0) for (let i = 0; i < nin; i++) { Ai[i] = 0; Axi[i] = 0; Axxi[i] = 0; Ati[i] = 0; }
        for (let j = 0; j < nout; j++) {
          let zb = Ao[j], zxb = X ? Axo[j] : 0, zxxb = X ? Axxo[j] : 0, ztb = T ? Ato[j] : 0;
          if (hidden) {
            const d1 = D1[j]; let nzb = zb * d1;
            if (X) { const d2 = D2[j], zx = ZX[j]; nzb += zxb * d2 * zx + zxxb * (D3[j] * zx * zx + d2 * ZXX[j]); zxb = zxb * d1 + zxxb * 2 * d2 * zx; zxxb *= d1; }
            if (T) { nzb += ztb * D2[j] * ZT[j]; ztb *= d1; }
            zb = nzb;
          }
          gb[j] += zb;
          const k0 = j * nin;
          if (T) for (let i = 0; i < nin; i++) { const k = k0 + i, w = W[k]; gW[k] += zb * a[i] + zxb * ax[i] + zxxb * axx[i] + ztb * at[i]; if (l > 0) { Ai[i] += w * zb; Axi[i] += w * zxb; Axxi[i] += w * zxxb; Ati[i] += w * ztb; } }
          else if (X) for (let i = 0; i < nin; i++) { const k = k0 + i, w = W[k]; gW[k] += zb * a[i] + zxb * ax[i] + zxxb * axx[i]; if (l > 0) { Ai[i] += w * zb; Axi[i] += w * zxb; Axxi[i] += w * zxxb; } }
          else for (let i = 0; i < nin; i++) { const k = k0 + i; gW[k] += zb * a[i]; if (l > 0) Ai[i] += W[k] * zb; }
        }
      }
    }
    zeroGrad() { for (let l = 0; l < this.L; l++) { this.gW[l].fill(0); this.gb[l].fill(0); } }
    /* Pas d'Adam (β₁ = 0,9 ; β₂ = 0,999) */
    step(lr) {
      this.t++; const b1 = 0.9, b2 = 0.999, c1 = 1 - b1 ** this.t, c2 = 1 - b2 ** this.t;
      const upd = (p, g, m, v) => { for (let i = 0; i < p.length; i++) { m[i] = b1 * m[i] + (1 - b1) * g[i]; v[i] = b2 * v[i] + (1 - b2) * g[i] * g[i]; p[i] -= lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8); } };
      for (let l = 0; l < this.L; l++) { upd(this.W[l], this.gW[l], this.mW[l], this.vW[l]); upd(this.b[l], this.gb[l], this.mb[l], this.vb[l]); }
    }
  }
  ML.Net = Net;
})();
