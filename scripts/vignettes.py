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

# --- Schéma coté du portique (page « poutres »)
f = plt.figure(figsize=(11, 7.2), dpi=110, facecolor="white"); ax = f.add_axes([0, 0, 1, 1]); ax.axis("off")
for a, b, c in els:
    ax.plot(*zip(nd[a], nd[b]), color=c, lw=8, solid_capstyle="round", zorder=2)
for k, (xk, yk) in nd.items():
    ax.plot(xk, yk, "o", ms=15, mfc="white", mec=RED, mew=3.5, zorder=5)
    dx, dy = {1: (-0.24, 0.2), 2: (-0.22, 0), 3: (-0.24, -0.2), 4: (-0.05, -0.27), 5: (0, -0.27), 6: (0.05, -0.27)}[k]
    ax.text(xk + dx, yk + dy, str(k), fontsize=19, fontweight="bold", color=NAVY, ha="center", va="center")
for i, (a, b, c) in enumerate(els):
    xm, ym = (nd[a][0] + nd[b][0]) / 2, (nd[a][1] + nd[b][1]) / 2
    dx, dy = [(0.2, 0), (0.2, 0), (-0.16, -0.16), (0, 0.17), (0, 0.17), (0, 0.17)][i]
    ax.text(xm + dx, ym + dy, f"({i + 1})", fontsize=14, color=STEEL, ha="center", va="center", fontweight="bold")
for k in (5, 6):
    ax.annotate("", xy=(nd[k][0], nd[k][1] + 0.09), xytext=(nd[k][0], nd[k][1] + 0.85), arrowprops=dict(color=RED, lw=3.5, arrowstyle="-|>", mutation_scale=26))
    ax.text(nd[k][0], nd[k][1] + 0.95, "700 kg", color=RED, fontsize=13, ha="center", fontweight="bold")
ax.add_patch(plt.Rectangle((-0.32, -0.14), 0.64, 0.1, color=NAVY)); ax.add_patch(plt.Rectangle((-0.32, 3.54), 0.64, 0.1, color=NAVY))
ax.text(-0.45, -0.09, "Appui au sol", ha="right", va="center", fontsize=13, color=NAVY); ax.text(-0.45, 3.59, "Fixation par étrier", ha="right", va="center", fontsize=13, color=NAVY)
ax.text(1.05, 2.95, "Tube carré", color=GREEN, fontsize=14, fontweight="bold", rotation=-45, ha="center", va="center")
ax.text(0.85, 1.48, "HEA", color=STEEL, fontsize=14, fontweight="bold", ha="center"); ax.text(-0.5, 0.9, "HEA", color=NAVY, fontsize=14, fontweight="bold", ha="center", rotation=90, va="center")
def cote(p, q, txt, dec=(0, 0), rot=0):
    ax.annotate("", xy=p, xytext=q, arrowprops=dict(arrowstyle="<->", color="#4b5d72", lw=1.4))
    ax.text((p[0] + q[0]) / 2 + dec[0], (p[1] + q[1]) / 2 + dec[1], txt, color="#4b5d72", fontsize=12.5, ha="center", va="center", rotation=rot, backgroundcolor="white")
cote((-1.35, 0), (-1.35, 3.5), "3 500 mm", rot=90)
cote((0, 1.02), (1.75, 1.02), "1 750"); cote((0, 0.62), (2.0, 0.62), "2 000"); cote((0, 0.22), (2.5, 0.22), "2 500 mm")
for xv, y0 in ((1.75, 1.02), (2.0, 0.62), (2.5, 0.22)):
    ax.plot([xv, xv], [y0 - 0.08, 1.62], color="#b8c2cc", lw=1, ls=":", zorder=1)
ax.set_xlim(-3.0, 4.2); ax.set_ylim(-0.45, 4.25); ax.set_aspect("equal", adjustable="datalim")
f.savefig(IMG / "portique-schema.png", dpi=110, facecolor="white"); plt.close(f); print("schéma : portique-schema.png")

# --- Barre en traction : barreau à deux tronçons et son modèle discret (vignette de la fiche)
f, ax = fig(CREAM)
ax.add_patch(plt.Rectangle((-0.5, 0), 1.0, 1.0, fc="#dfe8f1", ec=STEEL, lw=4))
ax.add_patch(plt.Rectangle((-0.316, 1.0), 0.632, 1.0, fc="#d9efe6", ec=GREEN, lw=4))
ax.add_patch(plt.Polygon([[0, 0], [-0.3, -0.36], [0.3, -0.36]], color=STEEL)); ax.add_patch(plt.Rectangle((-0.5, -0.44), 1.0, 0.08, color=STEEL))
ax.annotate("", xy=(0, 2.85), xytext=(0, 2.05), arrowprops=dict(color=RED, lw=5, arrowstyle="-|>", mutation_scale=32))
ax.text(0.22, 2.5, "1 000 N", color=RED, fontsize=20, fontweight="bold", va="center")
xd = 2.6
ax.plot([xd, xd], [0, 1], color=STEEL, lw=8, solid_capstyle="round"); ax.plot([xd, xd], [1, 2], color=GREEN, lw=8, solid_capstyle="round")
for k, yk in enumerate((0, 1, 2)):
    ax.plot(xd, yk, "o", ms=20, mfc="white", mec=RED, mew=4.5, zorder=5)
    ax.text(xd + 0.3, yk, f"Nœud {k + 1}", fontsize=19, fontweight="bold", color=NAVY, va="center")
ax.add_patch(plt.Polygon([[xd, 0], [xd - 0.3, -0.36], [xd + 0.3, -0.36]], color=STEEL)); ax.add_patch(plt.Rectangle((xd - 0.5, -0.44), 1.0, 0.08, color=STEEL))
ax.annotate("", xy=(1.9, 1.0), xytext=(0.95, 1.0), arrowprops=dict(color="#f0a03c", lw=6, arrowstyle="-|>", mutation_scale=34))
ax.set_xlim(-2.2, 5.6); ax.set_ylim(-0.95, 3.25); ax.set_aspect("equal", adjustable="datalim")
sauver(f, "pr-barre.png")

# --- Processus en 8 étapes : plaque maillée déformée et matrice globale creuse (vignette de la fiche)
f, ax = fig(CREAM)
nx_, ny_, Lp, Hp = 10, 3, 4.0, 1.0
wp = lambda x: -0.55 * (3 * Lp * x**2 - x**3) / (2 * Lp**3)
dwp = lambda x: -0.55 * (6 * Lp * x - 3 * x**2) / (2 * Lp**3)
Pp = lambda x, z: (x - z * dwp(x), z + wp(x) + 2.0)
polys, vals = [], []
for i in range(nx_):
    for j in range(ny_):
        x0, x1 = Lp * i / nx_, Lp * (i + 1) / nx_; z0, z1 = -Hp / 2 + Hp * j / ny_, -Hp / 2 + Hp * (j + 1) / ny_
        polys.append([Pp(x0, z0), Pp(x1, z0), Pp(x1, z1), Pp(x0, z1)]); vals.append((Lp - (x0 + x1) / 2) * (z0 + z1) / 2)
pc = PolyCollection(polys, array=np.array(vals), cmap="RdBu_r", edgecolors=NAVY, lw=1.6); pc.set_clim(-1.4, 1.4); ax.add_collection(pc)
for i in range(nx_ + 1):
    for j in range(ny_ + 1):
        ax.plot(*Pp(Lp * i / nx_, -Hp / 2 + Hp * j / ny_), "o", ms=6.5, mfc="white", mec=RED, mew=1.8, zorder=5)
ax.plot([0, 0], [1.25, 2.75], color=NAVY, lw=9)
tipp = Pp(Lp, Hp / 2); ax.annotate("", xy=(tipp[0], tipp[1] + 0.04), xytext=(tipp[0], tipp[1] + 0.8), arrowprops=dict(color=RED, lw=4.5, arrowstyle="-|>", mutation_scale=28))
# matrice creuse en bande
nd_ = 2 * (nx_ + 1) * (ny_ + 1); motif = np.zeros((nd_, nd_))
for i in range(nx_):
    for j in range(ny_):
        nn_ = [i * (ny_ + 1) + j, (i + 1) * (ny_ + 1) + j, (i + 1) * (ny_ + 1) + j + 1, i * (ny_ + 1) + j + 1]
        dd_ = [2 * n + k for n in nn_ for k in (0, 1)]
        for a_ in dd_:
            for b_ in dd_:
                motif[a_, b_] = 1
from matplotlib.colors import ListedColormap
ax.imshow(motif, extent=[5.0, 7.6, -0.9, 1.7], cmap=ListedColormap(["#ffffff", NAVY]), interpolation="nearest", zorder=3)
ax.add_patch(plt.Rectangle((5.0, -0.9), 2.6, 2.6, fill=False, ec=NAVY, lw=2.5, zorder=4))
ax.text(6.3, 2.0, "[K]", fontsize=24, fontweight="bold", color=NAVY, ha="center")
for k, (xk, yk) in enumerate([(0.3, -0.55), (1.2, -0.55), (2.1, -0.55), (3.0, -0.55)]):
    ax.add_patch(plt.Circle((xk, yk), 0.3, color=[GREEN, GREEN, STEEL, PINK][k], zorder=4)); ax.text(xk, yk - 0.02, str(k + 1), fontsize=17, fontweight="bold", color="white" if k < 3 else NAVY, ha="center", va="center", zorder=5)
ax.text(3.75, -0.57, "… 8", fontsize=19, fontweight="bold", color=NAVY, ha="center", va="center")
ax.set_xlim(-0.6, 8.1); ax.set_ylim(-1.3, 3.6); ax.set_aspect("equal", adjustable="datalim")
sauver(f, "pr-processus.png")
