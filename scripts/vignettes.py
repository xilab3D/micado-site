"""Génère les vignettes des fiches prototypes (static/img/pr-*.png, 960 x 600) aux couleurs du site.

    python3 scripts/vignettes.py
"""
import json, pathlib
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection

RACINE = pathlib.Path(__file__).resolve().parent.parent
IMG = RACINE / "static" / "img"
NAVY, STEEL, GREEN, GREEN_L, PINK, CREAM, RED = "#012241", "#38587b", "#007050", "#00a274", "#febfcc", "#f9f1e6", "#e04b5f"


def fig(fond="white"):
    f = plt.figure(figsize=(9.6, 6.0), dpi=100, facecolor=fond)
    ax = f.add_axes([0, 0, 1, 1]); ax.set_facecolor(fond); ax.axis("off")
    return f, ax


def sauver(f, nom):
    f.savefig(IMG / nom, dpi=100, facecolor=f.get_facecolor()); plt.close(f); print("vignette :", nom)


# --- Éléments finis 1D : fonctions chapeaux et solution EF / analytique
f, ax = fig(CREAM)
n = 4; xn = np.linspace(0, 1, n + 1); x = np.linspace(0, 1, 400)
for j, c in zip(range(n + 1), [GREEN, RED, STEEL, "#f0a03c", "#7b4fb0"]):
    ax.plot(x, 0.42 * np.clip(1 - np.abs(x - xn[j]) * n, 0, None), color=c, lw=3, alpha=.9)
ax.plot(x, 0.55 + 0.8 * x * (2 - x) / 2 * 2, color=NAVY, lw=3, ls=(0, (6, 4)))
ax.plot(xn, 0.55 + 0.8 * xn * (2 - xn), "o-", color=GREEN, lw=4, ms=13, mfc="white", mew=3.5)
ax.plot(xn, 0 * xn, "o", color=NAVY, ms=9)
ax.set_xlim(-0.08, 1.08); ax.set_ylim(-0.12, 1.5)
sauver(f, "pr-ef1d.png")

# --- Analyse des contraintes : plaque trouée de Kirsch (Von Mises)
f, ax = fig(NAVY)
g = np.linspace(-3.2, 3.2, 700); X, Y = np.meshgrid(g, g * 0.625)
r = np.hypot(X, Y); th = np.arctan2(Y, X); a2 = 1 / r**2; a4 = a2**2
srr = 0.5 * (1 - a2) + 0.5 * (1 - 4 * a2 + 3 * a4) * np.cos(2 * th)
stt = 0.5 * (1 + a2) - 0.5 * (1 + 3 * a4) * np.cos(2 * th)
srt = -0.5 * (1 + 2 * a2 - 3 * a4) * np.sin(2 * th)
c, s = np.cos(th), np.sin(th)
sxx = srr * c**2 + stt * s**2 - 2 * srt * c * s; syy = srr * s**2 + stt * c**2 + 2 * srt * c * s; sxy = (srr - stt) * c * s + srt * (c**2 - s**2)
vm = np.sqrt(sxx**2 - sxx * syy + syy**2 + 3 * sxy**2); vm[r < 1] = np.nan
ax.imshow(vm, extent=[-3.2, 3.2, -2, 2], origin="lower", cmap="inferno", vmin=0, vmax=3, aspect="auto")
ax.add_patch(plt.Circle((0, 0), 1, fc=NAVY, ec="white", lw=3))
sauver(f, "pr-contraintes.png")

# --- SIMP : poutre MBB complète (fonctions du notebook)
nb = json.load(open(RACINE / "notebooks" / "optimisation-topologique-simp.ipynb"))
ns = {}
for i in (1, 11, 13, 15, 17):
    src = "\n".join(l for l in "".join(nb["cells"][i]["source"]).split("\n") if not l.lstrip().startswith("%"))
    exec(compile(src.split("# Vérification rapide")[0].split("KE = element_stiffness()")[0], f"cellule {i}", "exec"), ns)
xs, _ = ns["topopt"](120, 40, volfrac=0.4, p=3.0, rmin=2.4, bc="mbb", max_iter=120, verbose=False)
f, ax = fig("white")
ax.imshow(np.hstack([xs[:, ::-1], xs]), cmap="gray_r", vmin=0, vmax=1, extent=[-3, 3, 0, 1], aspect="equal")
ax.set_xlim(-3.2, 3.2); ax.set_ylim(-1.5, 2.5)
ax.annotate("", xy=(0, 1.02), xytext=(0, 1.75), arrowprops=dict(color=RED, lw=5, arrowstyle="-|>", mutation_scale=34))
for xa in (-2.95, 2.95):
    ax.add_patch(plt.Polygon([[xa, 0], [xa - 0.16, -0.28], [xa + 0.16, -0.28]], color=STEEL))
sauver(f, "pr-simp.png")

# --- PINN : carte u(x, t) de la chaleur et points de collocation
f, ax = fig(NAVY)
xx, tt = np.meshgrid(np.linspace(0, 1, 300), np.linspace(0, 1, 300))
ax.imshow(np.sin(np.pi * xx) * np.exp(-0.25 * np.pi**2 * tt), extent=[0, 1, 0, 1], origin="lower", cmap="inferno", aspect="auto", vmin=0, vmax=1)
rng = np.random.default_rng(3)
ax.scatter(rng.random(260), rng.random(260), s=9, color="white", alpha=.55, lw=0)
ax.scatter(rng.random(40), np.zeros(40) + 0.012, s=34, color=GREEN_L, lw=0)
for xb in (0.008, 0.992):
    ax.scatter(np.full(26, xb), rng.random(26), s=34, color="#7fd0ff", lw=0)
ax.set_xlim(0, 1); ax.set_ylim(0, 1)
sauver(f, "pr-pinn.png")

# --- DeepXDE : la fonction à apprendre (forme du jeu de données : oscillations, marche en x = 100)
f, ax = fig(CREAM)
xd = np.sort(rng.uniform(-73, 273, 230))
yd = np.where(xd < 100, 0.16 * np.exp(-(xd + 73) / 110) * np.cos((xd + 73) / 5.6), 1 + 0.02 * np.exp((xd - 100) / 95) * np.cos((xd - 100) / 5.6) * 1.2)
xl = np.linspace(-73, 273, 1500)
yl = np.where(xl < 100, 0.16 * np.exp(-(xl + 73) / 110) * np.cos((xl + 73) / 5.6), 1 + 0.02 * np.exp((xl - 100) / 95) * np.cos((xl - 100) / 5.6) * 1.2)
ax.plot(xl, yl, color=RED, lw=3.5)
ax.scatter(xd, yd + rng.normal(0, 0.004, xd.size), s=46, color=STEEL, zorder=3, lw=0)
ax.set_xlim(-95, 295); ax.set_ylim(-0.55, 1.6)
sauver(f, "pr-deepxde.png")

# --- C3D8 : coupe de la poutre cantilever déformée, colorée par sigma_xx
f, ax = fig("white")
L, h, nx, nz, amp = 1.0, 0.1, 10, 4, 0.18
polys, vals = [], []
w = lambda x: -amp * (3 * L * x**2 - x**3) / 2
dw = lambda x: -amp * (6 * L * x - 3 * x**2) / 2
P = lambda x, z: (x - z * dw(x), z + w(x))
sub = 6
for i in range(nx):
    for k in range(nz):
        for a in range(sub):
            for b in range(sub):
                x0, x1 = L * (i + a / sub) / nx, L * (i + (a + 1) / sub) / nx
                z0, z1 = -h / 2 + h * (k + b / sub) / nz, -h / 2 + h * (k + (b + 1) / sub) / nz
                polys.append([P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1)]); vals.append((L - (x0 + x1) / 2) * (z0 + z1) / 2)
pc = PolyCollection(polys, array=np.array(vals), cmap="RdBu_r", edgecolors="face", lw=.3); pc.set_clim(-0.05, 0.05); ax.add_collection(pc)
for i in range(nx + 1):
    xa = L * i / nx; ax.plot(*zip(P(xa, -h / 2), P(xa, h / 2)), color=NAVY, lw=1.1, alpha=.6)
for k in range(nz + 1):
    za = -h / 2 + h * k / nz; xs_ = np.linspace(0, L, 60); ax.plot(*zip(*[P(v, za) for v in xs_]), color=NAVY, lw=1.1, alpha=.6)
ax.plot([0, 0], [-0.11, 0.11], color=NAVY, lw=9)
tip = P(L, h / 2); ax.annotate("", xy=(tip[0], tip[1] + 0.005), xytext=(tip[0], tip[1] + 0.14), arrowprops=dict(color=RED, lw=5, arrowstyle="-|>", mutation_scale=30))
ax.set_xlim(-0.08, 1.12); ax.set_ylim(-0.50, 0.25); ax.set_aspect("equal", adjustable="datalim")
sauver(f, "pr-c3d8.png")

# --- Portique à 6 nœuds (page « poutres »)
f, ax = fig(CREAM)
nd = {1: (0, 0), 2: (0, 1.75), 3: (0, 3.5), 4: (1.75, 1.75), 5: (2.0, 1.75), 6: (2.5, 1.75)}
els = [(1, 2, NAVY), (2, 3, NAVY), (3, 4, GREEN), (2, 4, STEEL), (4, 5, STEEL), (5, 6, STEEL)]
for a, b, c in els:
    ax.plot(*zip(nd[a], nd[b]), color=c, lw=9, solid_capstyle="round")
for k, (xk, yk) in nd.items():
    ax.plot(xk, yk, "o", ms=17, mfc="white", mec=RED, mew=4, zorder=5)
    ax.text(xk - 0.2 if xk == 0 else xk, yk + (0 if xk == 0 else 0.26), str(k), fontsize=22, fontweight="bold", color=NAVY, ha="center", va="center")
for k in (5, 6):
    ax.annotate("", xy=(nd[k][0], nd[k][1] + 0.1), xytext=(nd[k][0], nd[k][1] + 0.95), arrowprops=dict(color=RED, lw=4, arrowstyle="-|>", mutation_scale=28))
for k in (1, 3):
    ax.add_patch(plt.Rectangle((nd[k][0] - 0.3, nd[k][1] - (0.16 if k == 1 else -0.04)), 0.6, 0.12, color=NAVY))
ax.set_xlim(-2.0, 4.5); ax.set_ylim(-0.45, 3.95); ax.set_aspect("equal", adjustable="datalim")
sauver(f, "pr-portique.png")
