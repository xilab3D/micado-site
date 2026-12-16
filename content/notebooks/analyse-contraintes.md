---
title: "Bien lire un calcul éléments finis : contraintes, Von Mises et pièges classiques"
description: "Notebook interactif MICADO : tenseur des contraintes, cercle de Mohr, critères Von Mises / Tresca / Rankine, plaque de Kirsch, singularités."
vue: "nb"
url: "/prototypes/analyse-contraintes/"
notebook: "notebooks/analyse-contraintes.ipynb"
labs_js: ["contraintes"]
dependances: ""
---

L'analyse d'un calcul EF s'arrête à une carte de **Von Mises** colorée et au pic de contrainte. C'est un raccourci qui comporte des risques :

- Von Mises **n'a pas de signe** : il ne distingue pas la traction de la compression.
- Von Mises **n'est pas adapté à tous les matériaux** : il est calibré pour les matériaux ductiles (métaux). Pour la fonte, le béton, les céramiques, les composites, les plastiques il peut être trompeur.
- Le **maillage** introduit des sauts de contraintes entre éléments. Le post-traitement les masque souvent par moyennage — sans dire au lecteur que la qualité du résultat se cache justement dans l'amplitude de ces sauts.
- Aux **singularités géométriques** (angles rentrants, charges ponctuelles), la contrainte ne converge **jamais**. Lire un pic de Von Mises à cet endroit n'a aucun sens physique.

Ce notebook reprend ces points un par un, avec des exemples visuels sur des cas analytiques simples (Kirsch, poutre en flexion, mailles triangulaires), pour donner à l'ingénieur une grille de lecture robuste.

## 1. Le tenseur des contraintes : ce que Von Mises résume (et ce qu'il cache)

En un point de la structure, l'état de contrainte est décrit par un **tenseur d'ordre 2 symétrique**, donc 6 composantes indépendantes en 3D :

$$
\boldsymbol{\sigma} = \begin{pmatrix} \sigma_{xx} & \sigma_{xy} & \sigma_{xz} \\ \sigma_{xy} & \sigma_{yy} & \sigma_{yz} \\ \sigma_{xz} & \sigma_{yz} & \sigma_{zz} \end{pmatrix}
$$

- Composantes diagonales : contraintes **normales** (traction si > 0, compression si < 0).
- Composantes hors-diagonales : contraintes de **cisaillement**.

Tout scalaire dérivé (Von Mises, Tresca, max principal, pression hydrostatique, etc.) **résume** ce tenseur en un seul nombre. Chaque résumé perd de l'information. Savoir lequel garder dépend du **matériau** et du **mode de ruine** redouté.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.tri as mtri
from matplotlib.colors import TwoSlopeNorm

np.set_printoptions(precision=3, suppress=True)
plt.rcParams['figure.dpi'] = 100
```

</details>


## 2. Cercle de Mohr : visualiser un état de contrainte 2D

En 2D (contraintes planes), l'état de contrainte se réduit à $(\sigma_{xx}, \sigma_{yy}, \sigma_{xy})$. Le cercle de Mohr permet de lire **toutes les contraintes normales et de cisaillement** sur tous les plans, par simple rotation.

- Centre du cercle : $\sigma_m = (\sigma_{xx} + \sigma_{yy})/2$ — c'est la contrainte **moyenne** (1/2 de la trace).
- Rayon : $R = \sqrt{\left(\frac{\sigma_{xx} - \sigma_{yy}}{2}\right)^2 + \sigma_{xy}^2}$
- Intersections avec l'axe horizontal : contraintes principales $\sigma_1 = \sigma_m + R$, $\sigma_2 = \sigma_m - R$.
- $\tau_{max} = R$ (cisaillement maximal).

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def plot_mohr(sxx, syy, sxy, ax, title=""):
    sm = 0.5 * (sxx + syy)
    R = np.sqrt(((sxx - syy) / 2)**2 + sxy**2)
    s1, s2 = sm + R, sm - R
    th = np.linspace(0, 2*np.pi, 200)
    ax.plot(sm + R*np.cos(th), R*np.sin(th), 'b-', lw=2)
    ax.plot([sxx, syy], [sxy, -sxy], 'ro-', label='état (x,y)')
    ax.plot([s1, s2], [0, 0], 'gs', markersize=10, label=f'$\\sigma_1$={s1:.1f}, $\\sigma_2$={s2:.1f}')
    ax.axhline(0, color='gray', lw=0.5); ax.axvline(0, color='gray', lw=0.5)
    ax.set_aspect('equal'); ax.grid(alpha=0.3)
    ax.set_xlabel(r'$\sigma$'); ax.set_ylabel(r'$\tau$')
    ax.set_title(title); ax.legend(fontsize=8)

fig, axes = plt.subplots(1, 4, figsize=(18, 4.5))
plot_mohr(100,   0,  0, axes[0], 'Traction simple\n$\\sigma_{xx}=100$')
plot_mohr(-100,  0,  0, axes[1], 'Compression simple\n$\\sigma_{xx}=-100$')
plot_mohr(  0,   0, 50, axes[2], 'Cisaillement pur\n$\\sigma_{xy}=50$')
plot_mohr( 80, -40, 30, axes[3], 'État mixte\n$(80, -40, 30)$')
plt.tight_layout(); plt.show()
```

</details>


{{< lab "mohr" >}}


**Lecture** :
- Cas 1 : $\sigma_1 = 100$, $\sigma_2 = 0$. Pure traction.
- Cas 2 : $\sigma_1 = 0$, $\sigma_2 = -100$. Pure compression. **Même Von Mises que le cas 1** mais comportement matériau totalement différent (béton, fonte).
- Cas 3 : $\sigma_1 = 50$, $\sigma_2 = -50$. Cisaillement = traction + compression à 45°.
- Cas 4 : état mixte. Un Von Mises seul ne suffit pas à le caractériser.

## 3. Contraintes principales et invariants

Les **contraintes principales** $\sigma_1 \geq \sigma_2 \geq \sigma_3$ sont les valeurs propres du tenseur. Elles correspondent aux contraintes normales sur les faces où le cisaillement est nul.

On peut décomposer le tenseur en deux parties :

$$
\boldsymbol{\sigma} = \underbrace{\sigma_h \, \boldsymbol{I}}_{\text{hydrostatique}} + \underbrace{\boldsymbol{s}}_{\text{déviatorique}}, \qquad \sigma_h = \frac{\text{tr}(\boldsymbol{\sigma})}{3}
$$

- La partie **hydrostatique** $\sigma_h$ correspond à un état de pression isotrope. Elle ne provoque pas de plastification dans les matériaux ductiles (J2).
- La partie **déviatorique** $\boldsymbol{s}$ porte le cisaillement responsable de la plasticité.

**Von Mises est construit uniquement à partir de $\boldsymbol{s}$.** C'est pour ça qu'il est insensible à la pression hydrostatique.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def decompose(sigma):
    """Sépare partie hydrostatique et déviatorique d'un tenseur 3x3."""
    sh = np.trace(sigma) / 3
    s_dev = sigma - sh * np.eye(3)
    return sh, s_dev

def von_mises(sigma):
    _, s = decompose(sigma)
    return np.sqrt(1.5 * np.sum(s * s))

# Exemple : pression hydrostatique seule -> Von Mises = 0
p = 200
sigma_hydro = -p * np.eye(3)
print("Pression hydrostatique pure :")
print(sigma_hydro)
sh, s = decompose(sigma_hydro)
print(f"  partie hydrostatique = {sh:.1f}")
print(f"  partie déviatorique  = \n{s}")
print(f"  Von Mises = {von_mises(sigma_hydro):.2f}")
print()

# Cisaillement pur : VM != 0
sigma_shear = np.array([[0, 50, 0], [50, 0, 0], [0, 0, 0]])
print("Cisaillement pur :")
print(f"  Von Mises = {von_mises(sigma_shear):.2f}  (théorique : sqrt(3)*50 = {np.sqrt(3)*50:.2f})")
```

</details>


<pre class="nb-out">Pression hydrostatique pure :
[[-200.   -0.   -0.]
 [  -0. -200.   -0.]
 [  -0.   -0. -200.]]
  partie hydrostatique = -200.0
  partie déviatorique  = 
[[0. 0. 0.]
 [0. 0. 0.]
 [0. 0. 0.]]
  Von Mises = 0.00

Cisaillement pur :
  Von Mises = 86.60  (théorique : sqrt(3)*50 = 86.60)</pre>


**Conséquence pratique** : un point sous **forte pression hydrostatique** (par exemple un coussinet en compression triaxiale) peut afficher un Von Mises modeste tout en étant proche d'un mode de ruine fragile. Inversement, un état de cisaillement pur produit du Von Mises sans contrainte normale dominante.

## 4. Les contraintes équivalentes : Von Mises, Tresca, Rankine

Plusieurs critères de ruine existent. Le bon choix dépend du matériau :

| Critère | Formule | Matériaux | Mode de ruine |
|---|---|---|---|
| **Von Mises** | $\sigma_{eq} = \sqrt{\frac{3}{2} \boldsymbol{s}:\boldsymbol{s}}$ | métaux ductiles (acier, alu) | plastification |
| **Tresca** | $\sigma_{eq} = \sigma_1 - \sigma_3$ | métaux ductiles (conservatif) | cisaillement max |
| **Rankine** (max principal) | $\sigma_{eq} = \sigma_1$ | matériaux fragiles (fonte, céramique, béton en traction) | clivage |
| **Mohr-Coulomb** | $f(\sigma_1, \sigma_3, c, \varphi)$ | sols, béton, roches | rupture asymétrique tract./comp. |

Pour un matériau **fragile** comme le béton, lire un Von Mises est trompeur : c'est $\sigma_1$ (max principal en traction) qui annonce la fissure.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Comparaison Von Mises vs Tresca vs Rankine dans le plan (sigma1, sigma2), sigma3=0
s1 = np.linspace(-200, 200, 400)
s2 = np.linspace(-200, 200, 400)
S1, S2 = np.meshgrid(s1, s2)

VM     = np.sqrt(S1**2 - S1*S2 + S2**2)
Tresca = np.maximum.reduce([np.abs(S1-S2), np.abs(S1), np.abs(S2)])
Rankine = np.maximum(S1, S2)

sigma_y = 100
fig, axes = plt.subplots(1, 3, figsize=(15, 5))
for ax, field, name in zip(axes, [VM, Tresca, Rankine], ['Von Mises', 'Tresca', 'Rankine ($\\sigma_1$)']):
    cs = ax.contour(S1, S2, field, levels=[sigma_y], colors='red', linewidths=2)
    ax.contourf(S1, S2, field, levels=20, cmap='viridis', alpha=0.6)
    ax.axhline(0, color='gray', lw=0.5); ax.axvline(0, color='gray', lw=0.5)
    ax.set_xlabel(r'$\sigma_1$'); ax.set_ylabel(r'$\sigma_2$')
    ax.set_title(f'{name}\n(rouge = limite à $\\sigma_y$={sigma_y})')
    ax.set_aspect('equal'); ax.grid(alpha=0.3)
plt.tight_layout(); plt.show()
```

</details>


{{< fig "notebooks/analyse-contraintes/fig-10-1.png" >}}


**Lecture** :
- Von Mises : ellipse symétrique → traction et compression équivalentes.
- Tresca : hexagone, plus conservatif que Von Mises.
- Rankine : la limite est juste $\sigma_1 = \sigma_y$, **insensible à la compression**. Un point en compression biaxiale n'est jamais critique selon Rankine.

## 5. Cas concret : la plaque infinie avec un trou (solution de Kirsch)

Plaque en traction uniaxiale $\sigma_\infty$ selon $x$, avec un trou circulaire de rayon $a$. Solution analytique de Kirsch (1898), en coordonnées polaires :

$$
\sigma_{rr} = \tfrac{\sigma_\infty}{2}\left(1 - \tfrac{a^2}{r^2}\right) + \tfrac{\sigma_\infty}{2}\left(1 - 4\tfrac{a^2}{r^2} + 3\tfrac{a^4}{r^4}\right)\cos 2\theta
$$
$$
\sigma_{\theta\theta} = \tfrac{\sigma_\infty}{2}\left(1 + \tfrac{a^2}{r^2}\right) - \tfrac{\sigma_\infty}{2}\left(1 + 3\tfrac{a^4}{r^4}\right)\cos 2\theta
$$
$$
\sigma_{r\theta} = -\tfrac{\sigma_\infty}{2}\left(1 + 2\tfrac{a^2}{r^2} - 3\tfrac{a^4}{r^4}\right)\sin 2\theta
$$

Au bord du trou ($r = a$) : $\sigma_{\theta\theta} = \sigma_\infty(1 - 2\cos 2\theta)$.
- À $\theta = \pi/2$ : $\sigma_{\theta\theta} = +3\sigma_\infty$ (concentration de contrainte $K_t = 3$, **traction**).
- À $\theta = 0$ : $\sigma_{\theta\theta} = -\sigma_\infty$ (**compression** !).

Donc : la même structure, sous le même chargement, présente simultanément une zone très tendue et une zone comprimée. Le Von Mises ne fait pas la différence.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def kirsch(x, y, sigma_inf=1.0, a=1.0):
    """Champ de contraintes de Kirsch en cartésien. NaN dans le trou."""
    r = np.sqrt(x**2 + y**2)
    th = np.arctan2(y, x)
    inside = r < a
    s = sigma_inf
    a2r2 = (a/r)**2
    a4r4 = (a/r)**4
    s_rr = 0.5*s*(1 - a2r2) + 0.5*s*(1 - 4*a2r2 + 3*a4r4)*np.cos(2*th)
    s_tt = 0.5*s*(1 + a2r2) - 0.5*s*(1 + 3*a4r4)*np.cos(2*th)
    s_rt = -0.5*s*(1 + 2*a2r2 - 3*a4r4)*np.sin(2*th)
    # Passage en cartésien (rotation)
    c, sn = np.cos(th), np.sin(th)
    sxx = s_rr*c**2 + s_tt*sn**2 - 2*s_rt*c*sn
    syy = s_rr*sn**2 + s_tt*c**2 + 2*s_rt*c*sn
    sxy = (s_rr - s_tt)*c*sn + s_rt*(c**2 - sn**2)
    for f in (sxx, syy, sxy):
        f[inside] = np.nan
    return sxx, syy, sxy

# Grille
n = 300
x = np.linspace(-3, 3, n); y = np.linspace(-3, 3, n)
X, Y = np.meshgrid(x, y)
Sxx, Syy, Sxy = kirsch(X, Y, sigma_inf=1.0, a=1.0)

# Contraintes principales 2D et Von Mises
def princ_2d(sxx, syy, sxy):
    sm = 0.5*(sxx + syy)
    R  = np.sqrt(((sxx - syy)/2)**2 + sxy**2)
    return sm + R, sm - R

S1, S2 = princ_2d(Sxx, Syy, Sxy)
VM = np.sqrt(Sxx**2 - Sxx*Syy + Syy**2 + 3*Sxy**2)
```

</details>


<details class="nb-code"><summary>Voir le code Python</summary>

```python
fig, axes = plt.subplots(2, 3, figsize=(15, 10))
fields = [Sxx, Syy, Sxy, S1, S2, VM]
titles = [r'$\sigma_{xx}$', r'$\sigma_{yy}$', r'$\sigma_{xy}$',
          r'$\sigma_1$ (max principal)', r'$\sigma_2$ (min principal)',
          r'Von Mises $\sigma_{eq}$']
for ax, f, t in zip(axes.flat, fields, titles):
    if t.startswith('Von'):
        im = ax.imshow(f, extent=[-3, 3, -3, 3], origin='lower', cmap='inferno')
    else:
        vmax = np.nanmax(np.abs(f))
        im = ax.imshow(f, extent=[-3, 3, -3, 3], origin='lower', cmap='RdBu_r',
                       norm=TwoSlopeNorm(vcenter=0, vmin=-vmax, vmax=vmax))
    ax.add_patch(plt.Circle((0, 0), 1, fill=False, color='k', lw=1.5))
    ax.set_title(t); ax.set_aspect('equal'); plt.colorbar(im, ax=ax, fraction=0.046)
plt.suptitle(r'Plaque trouée en traction $\sigma_\infty=1$ — solution de Kirsch', y=1.02)
plt.tight_layout(); plt.show()
```

</details>


{{< fig "notebooks/analyse-contraintes/fig-14-2.png" >}}


**Ce qu'il faut voir** :
- $\sigma_1$ (rouge = traction) culmine à **+3** au-dessus et au-dessous du trou.
- $\sigma_2$ (bleu = compression) descend à **-1** à gauche et à droite du trou. **Cette zone est en compression réelle**, invisible sur la carte de Von Mises.
- Von Mises affiche un pic à $\sim 3$ aux deux endroits : haut/bas (vraie traction de 3$\sigma_\infty$) **et** gauche/droite (compression de $\sigma_\infty$). Sans regarder $\sigma_1$ ou $\sigma_2$, impossible de savoir si on tire ou si on pousse.

## 6. Tension vs compression : pourquoi le signe change tout

Pour un matériau **fragile** asymétrique (ex : fonte, $\sigma_{ut} \approx 250$ MPa en traction, $\sigma_{uc} \approx 800$ MPa en compression), la zone critique n'est **pas** celle de Von Mises max, mais celle de $\sigma_1$ max.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Indicateur : taux de chargement selon trois critères, pour une fonte
sigma_ut = 250   # MPa, traction
sigma_uc = 800   # MPa, compression (valeur absolue)
sigma_y  = 250   # MPa, métal ductile équivalent

sigma_inf_appl = 100  # MPa, chargement
Sxx_a = Sxx * sigma_inf_appl
Syy_a = Syy * sigma_inf_appl
Sxy_a = Sxy * sigma_inf_appl
S1_a, S2_a = princ_2d(Sxx_a, Syy_a, Sxy_a)
VM_a = np.sqrt(Sxx_a**2 - Sxx_a*Syy_a + Syy_a**2 + 3*Sxy_a**2)

# Taux de charge : 1 = limite atteinte
tau_VM      = VM_a / sigma_y                                # ductile
tau_Rankine = np.maximum(S1_a / sigma_ut, -S2_a / sigma_uc) # fragile asymétrique

fig, axes = plt.subplots(1, 2, figsize=(13, 5.5))
for ax, f, t in zip(axes, [tau_VM, tau_Rankine],
                    ['Critère ductile (VM/$\\sigma_y$)\nLecture standard',
                     'Critère fragile asymétrique\n(traction/$\\sigma_{ut}$ vs compression/$\\sigma_{uc}$)']):
    im = ax.imshow(f, extent=[-3, 3, -3, 3], origin='lower', cmap='magma', vmin=0, vmax=1.5)
    ax.add_patch(plt.Circle((0, 0), 1, fill=False, color='cyan', lw=1.5))
    ax.contour(X, Y, f, levels=[1.0], colors='lime', linewidths=2)
    ax.set_title(t); ax.set_aspect('equal'); plt.colorbar(im, ax=ax, label='taux de charge')
plt.tight_layout(); plt.show()

print(f"Max taux Von Mises   : {np.nanmax(tau_VM):.2f}  (zones haut/bas ET gauche/droite)")
print(f"Max taux fragile     : {np.nanmax(tau_Rankine):.2f}  (zones haut/bas seulement)")
```

</details>


<pre class="nb-out">Max taux Von Mises   : 1.17  (zones haut/bas ET gauche/droite)
Max taux fragile     : 1.17  (zones haut/bas seulement)</pre>


{{< lab "kirsch" >}}


Avec la fonte, la zone gauche/droite (en compression) est **bien moins critique** que ne le suggère le Von Mises. Lire Von Mises pour ce matériau, c'est sur-dimensionner inutilement, voire chercher le mauvais point chaud.

## 7. Poutre en flexion : fibres tendues vs fibres comprimées

Cas d'école : poutre console encastrée, force ponctuelle en bout. Théorie d'Euler-Bernoulli :

$$
\sigma_{xx}(x, y) = -\frac{M(x) \, y}{I}, \qquad M(x) = -F(L - x)
$$

$y$ est compté depuis la fibre neutre. Fibres supérieures (y > 0) : un signe ; fibres inférieures (y < 0) : signe opposé. Von Mises ne voit qu'une valeur absolue.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Poutre console : L=10, h=1, encastrée à x=0, F vers le bas en x=L
L_b, h_b = 10.0, 1.0
F = 1.0
I = h_b**3 / 12  # par unité d'épaisseur
x_b = np.linspace(0, L_b, 200)
y_b = np.linspace(-h_b/2, h_b/2, 60)
Xb, Yb = np.meshgrid(x_b, y_b)
M = -F * (L_b - Xb)
Sxx_b = -M * Yb / I
VM_b = np.abs(Sxx_b)  # cas uniaxial : VM = |sigma_xx|

fig, axes = plt.subplots(2, 1, figsize=(12, 6), sharex=True)
vmax = np.max(np.abs(Sxx_b))
im0 = axes[0].imshow(Sxx_b, extent=[0, L_b, -h_b/2, h_b/2], origin='lower', aspect='auto',
                     cmap='RdBu_r', norm=TwoSlopeNorm(vcenter=0, vmin=-vmax, vmax=vmax))
axes[0].set_title(r'$\sigma_{xx}$ : signe visible (rouge = traction, bleu = compression)')
axes[0].set_ylabel('y'); plt.colorbar(im0, ax=axes[0])

im1 = axes[1].imshow(VM_b, extent=[0, L_b, -h_b/2, h_b/2], origin='lower', aspect='auto', cmap='inferno')
axes[1].set_title('Von Mises : signe perdu, fibres tendues et comprimées indistinguables')
axes[1].set_xlabel('x'); axes[1].set_ylabel('y'); plt.colorbar(im1, ax=axes[1])
plt.tight_layout(); plt.show()
```

</details>


{{< fig "notebooks/analyse-contraintes/fig-20-3.png" >}}


Pour le dimensionnement à la **fatigue**, le signe est essentiel : c'est la traction qui ouvre les fissures. Pour le **flambement local** d'une aile mince, c'est la compression qui pilote. Sans regarder $\sigma_{xx}$ (ou $\sigma_1$), on ne peut pas conclure.

## 8. Sauts de contraintes aux nœuds : ce que cache le moyennage

En éléments finis classiques (déplacements nodaux), les déplacements sont **continus** entre éléments mais leurs **dérivées** (donc les déformations et les contraintes) ne le sont pas. À la frontière entre deux éléments, on a deux valeurs différentes de $\boldsymbol{\sigma}$.

Tous les post-processeurs proposent par défaut un **moyennage nodal** : pour chaque nœud, on moyenne les contraintes des éléments qui l'entourent. Le résultat est lisse, joli — et masque l'erreur.

L'**amplitude du saut** entre éléments est un **indicateur d'erreur** (base de l'estimateur Zienkiewicz-Zhu) : si elle est grande, le maillage est trop grossier localement.

Démonstration sur un maillage triangulaire grossier d'une plaque trouée.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Construction d'un maillage triangulaire simple sur un quart de plaque trouée
# (plaque [0,3]x[0,3], trou r<1 enlevé). Triangulation Delaunay sur points aléatoires.
rng = np.random.default_rng(0)
n_pts = 250
pts = []
while len(pts) < n_pts:
    p = rng.uniform([0, 0], [3, 3])
    if np.linalg.norm(p) >= 1.05:
        pts.append(p)
# Ajout de points sur le bord du trou et le bord extérieur pour propreté
th_arc = np.linspace(0, np.pi/2, 30)
pts += list(np.c_[1.001*np.cos(th_arc), 1.001*np.sin(th_arc)])
pts += [(0, y) for y in np.linspace(1, 3, 12)]
pts += [(x, 0) for x in np.linspace(1, 3, 12)]
pts += [(3, y) for y in np.linspace(0, 3, 12)] + [(x, 3) for x in np.linspace(0, 3, 12)]
pts = np.array(pts)
tri = mtri.Triangulation(pts[:, 0], pts[:, 1])

# On masque les triangles dont le centroïde est dans le trou
xc = pts[tri.triangles].mean(axis=1)
mask = np.linalg.norm(xc, axis=1) < 1.0
tri.set_mask(mask)

# Évaluation analytique de Kirsch au centroïde de chaque triangle (= contrainte 'élémentaire' constante)
xc_keep = xc[~mask]
Sxx_e, Syy_e, Sxy_e = kirsch(xc_keep[:, 0], xc_keep[:, 1])
VM_e = np.sqrt(Sxx_e**2 - Sxx_e*Syy_e + Syy_e**2 + 3*Sxy_e**2)

# Champ rendu visible sur les triangles non masqués
VM_tri = np.full(len(tri.triangles), np.nan)
VM_tri[~mask] = VM_e

# Moyennage nodal : pour chaque nœud, moyenne des VM des triangles l'entourant
n_nodes = len(pts)
VM_node_sum = np.zeros(n_nodes)
VM_node_cnt = np.zeros(n_nodes)
for it, t in enumerate(tri.triangles):
    if mask[it]: continue
    for n_idx in t:
        VM_node_sum[n_idx] += VM_tri[it]
        VM_node_cnt[n_idx] += 1
VM_node = np.where(VM_node_cnt > 0, VM_node_sum / np.maximum(VM_node_cnt, 1), np.nan)
```

</details>


<details class="nb-code"><summary>Voir le code Python</summary>

```python
fig, axes = plt.subplots(1, 3, figsize=(17, 5.5))

# (a) Brut par élément (constant) : on voit les sauts
tpc = axes[0].tripcolor(tri, facecolors=VM_tri, cmap='inferno', edgecolors='k', linewidth=0.3)
axes[0].set_title('(a) Von Mises par élément (brut)\nsauts visibles entre triangles')
plt.colorbar(tpc, ax=axes[0])

# (b) Moyenné aux nœuds (interpolation linéaire)
tpc2 = axes[1].tripcolor(tri, VM_node, shading='gouraud', cmap='inferno')
axes[1].triplot(tri, color='k', lw=0.2, alpha=0.5)
axes[1].set_title('(b) Von Mises moyenné aux nœuds\nlisse — ressemblant à un "vrai" résultat')
plt.colorbar(tpc2, ax=axes[1])

# (c) Indicateur d'erreur : amplitude max du saut sur les triangles voisins de chaque nœud
VM_node_min = np.full(n_nodes, np.inf); VM_node_max = np.full(n_nodes, -np.inf)
for it, t in enumerate(tri.triangles):
    if mask[it]: continue
    for n_idx in t:
        VM_node_min[n_idx] = min(VM_node_min[n_idx], VM_tri[it])
        VM_node_max[n_idx] = max(VM_node_max[n_idx], VM_tri[it])
jump = np.where(VM_node_cnt > 0, VM_node_max - VM_node_min, np.nan)
tpc3 = axes[2].tripcolor(tri, jump, shading='gouraud', cmap='Reds')
axes[2].triplot(tri, color='k', lw=0.2, alpha=0.5)
axes[2].set_title('(c) Amplitude du saut autour de chaque nœud\n= indicateur d\'erreur (Z-Z)')
plt.colorbar(tpc3, ax=axes[2])

for ax in axes:
    ax.set_aspect('equal'); ax.set_xlim(0, 3); ax.set_ylim(0, 3)
    ax.add_patch(plt.Circle((0, 0), 1, fill=False, color='cyan', lw=1.5))
plt.tight_layout(); plt.show()
```

</details>


{{< fig "notebooks/analyse-contraintes/fig-24-4.png" >}}


**Ce qu'il faut comprendre** :

- (a) Le **résultat brut** par élément est dentelé. Les sauts entre triangles voisins traduisent l'erreur de discrétisation locale.
- (b) Le **moyennage nodal** lisse tout. Joli, mais l'erreur est cachée. Si quelqu'un montre cette carte sans afficher le maillage, on n'a aucun moyen de juger la qualité.
- (c) **L'amplitude des sauts** révèle où le maillage est insuffisant : ici près du bord du trou, là où le gradient de contrainte est le plus fort. C'est la base de l'**estimateur Z-Z** (Zienkiewicz-Zhu) utilisé pour le **remaillage adaptatif** dans Code_Aster, Ansys, Abaqus.

**Réflexe ingénieur** : exiger systématiquement la carte des contraintes **non moyennées** ("Element solution" / "Unaveraged" dans les codes commerciaux), au moins en relecture. C'est le seul moyen de voir si le maillage est mûr.

## 9. Singularités géométriques : l'équerre en L

Cas typique du bureau d'études : une **équerre en L** (support, ferrure, console pliée). À l'**angle rentrant intérieur** de l'équerre, la solution exacte de l'élasticité présente une singularité — la contrainte tend vers l'infini quand on s'approche du coin.

**Pourquoi ?** Près d'un coin d'angle d'ouverture $\omega$, la solution de Williams (1952) donne un développement asymptotique :

$$
\sigma_{ij}(r, \theta) \sim K \, r^{\lambda - 1} \, f_{ij}(\theta), \qquad r \to 0
$$

où $\lambda$ est racine d'une équation transcendante dépendant de $\omega$ :

| Angle d'ouverture matière $\omega$ | $\lambda$ (mode I) | Comportement |
|---|---|---|
| 90° (coin convexe extérieur) | 1.000 | régulier |
| 180° (bord plat) | 1.000 | régulier |
| **270° (angle rentrant à 90°)** | **0.5445** | **singulier en $r^{-0{,}455}$** |
| 360° (fissure) | 0.500 | singulier en $r^{-0{,}5}$ (mécanique de la rupture) |

Une équerre à angle vif est donc, du point de vue mathématique, une **fissure dégradée** : moins sévère qu'une vraie fissure, mais quand même singulière.

Démonstration en trois temps : (1) la géométrie, (2) le champ asymptotique près du coin, (3) le profil radial qui diverge.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# (1) Géométrie de l'équerre en L : encastrée en haut, force à l'extrémité libre
from matplotlib.patches import Polygon, FancyArrowPatch

fig, ax = plt.subplots(figsize=(7, 7))

# L-shape : épaisseur 1, deux branches de longueur 4
L_shape = np.array([[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4]])
ax.add_patch(Polygon(L_shape, closed=True, facecolor='lightgray', edgecolor='k', lw=1.5))

# Encastrement (en haut)
for xh in np.linspace(0, 1, 6):
    ax.plot([xh, xh - 0.15], [4, 4.25], 'k-', lw=1)
ax.plot([0, 1], [4, 4], 'k-', lw=3)
ax.text(0.5, 4.45, 'encastrement', ha='center', fontsize=10)

# Force à l'extrémité libre
ax.add_patch(FancyArrowPatch((4, 0.5), (4.8, 0.5), arrowstyle='->,head_length=10,head_width=8',
                              color='red', lw=2.5, mutation_scale=1))
ax.text(4.9, 0.5, 'F', color='red', fontsize=16, va='center')

# Mise en évidence du coin rentrant
ax.plot(1, 1, 'o', color='red', markersize=14, mec='darkred', mew=2)
ax.annotate('angle rentrant\n(singularité $r^{-0,455}$)',
            xy=(1, 1), xytext=(2.2, 2.5),
            fontsize=11, color='darkred',
            arrowprops=dict(arrowstyle='->', color='darkred', lw=1.5))

# Coin convexe extérieur (régulier) pour contraste
ax.plot(4, 1, 'o', color='green', markersize=10, mec='darkgreen', mew=2)
ax.annotate('coin convexe\n(régulier)',
            xy=(4, 1), xytext=(3.0, 3.2),
            fontsize=10, color='darkgreen',
            arrowprops=dict(arrowstyle='->', color='darkgreen', lw=1.2))

ax.set_xlim(-0.5, 6); ax.set_ylim(-0.5, 5)
ax.set_aspect('equal'); ax.grid(alpha=0.3)
ax.set_title('Équerre en L : la singularité est au coin intérieur')
plt.tight_layout(); plt.show()
```

</details>


{{< fig "notebooks/analyse-contraintes/fig-27-5.png" >}}


### Champ asymptotique près du coin (Williams, mode I)

Pour un angle rentrant à 90° (matière occupant 270°), le mode I dominant donne :

$$
\begin{aligned}
\sigma_{rr}    &= K \, r^{\lambda-1} \big[ (1+\lambda)\cos((\lambda-1)\theta) - C \, (\lambda-3)\cos((\lambda+1)\theta) \big] \\
\sigma_{\theta\theta} &= K \, r^{\lambda-1} \big[ (3-\lambda)\cos((\lambda-1)\theta) + C \, (\lambda-1)\cos((\lambda+1)\theta) \big] \\
\sigma_{r\theta}      &= K \, r^{\lambda-1} (\lambda-1) \big[ \sin((\lambda-1)\theta) + C \sin((\lambda+1)\theta) \big]
\end{aligned}
$$

avec $\theta$ mesuré depuis l'une des faces libres, $\lambda \approx 0{,}5445$ et $C$ déterminé par les conditions de bord libre. On visualise Von Mises sur un quart de couronne autour du coin pour voir l'allure du champ singulier.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# (2) Champ asymptotique de Williams au voisinage du coin rentrant 90° (matière sur 270°)
lam = 0.5445       # mode I, angle rentrant à 90°
K = 1.0            # facteur d'intensité (arbitraire pour la visualisation)
C = -np.cos((lam - 1) * 3*np.pi/2) / np.cos((lam + 1) * 3*np.pi/2)  # bord libre

def williams_VM(r, theta):
    pref = K * r**(lam - 1)
    s_rr = pref * ((1 + lam)*np.cos((lam-1)*theta) - C*(lam-3)*np.cos((lam+1)*theta))
    s_tt = pref * ((3 - lam)*np.cos((lam-1)*theta) + C*(lam-1)*np.cos((lam+1)*theta))
    s_rt = pref * (lam - 1)*(np.sin((lam-1)*theta) + C*np.sin((lam+1)*theta))
    # Von Mises 2D (contraintes planes, sigma_zz = 0)
    return np.sqrt(s_rr**2 - s_rr*s_tt + s_tt**2 + 3*s_rt**2)

# Maillage polaire local autour du coin (coin à l'origine, matière sur 0..270°)
r = np.linspace(0.02, 1.0, 200)
theta = np.linspace(0, 1.5*np.pi, 270)  # 0 à 270°
R, TH = np.meshgrid(r, theta)
VM_field = williams_VM(R, TH)

# Cartesien (coin = (1,1) dans le repère de la pièce)
X = 1 + R * np.cos(TH + np.pi)  # rotation pour orienter les faces libres correctement
Y = 1 + R * np.sin(TH + np.pi)

fig, ax = plt.subplots(figsize=(8, 8))
pcm = ax.pcolormesh(X, Y, np.log10(VM_field), cmap='inferno', shading='auto')
ax.add_patch(Polygon(L_shape, closed=True, fill=False, edgecolor='cyan', lw=2))
ax.plot(1, 1, 'o', color='red', markersize=10, mec='white', mew=1.5)
plt.colorbar(pcm, ax=ax, label=r'$\log_{10}(\sigma_{VM})$ — champ asymptotique de Williams')
ax.set_xlim(-0.5, 5); ax.set_ylim(-0.5, 5)
ax.set_aspect('equal'); ax.set_title('Champ singulier près du coin rentrant')
plt.tight_layout(); plt.show()
```

</details>


<pre class="nb-out">/var/folders/g2/9f_lvx9j7gn6h2wq40kn8m840000gn/T/ipykernel_1345/2770493941.py:25: UserWarning: The input coordinates to pcolormesh are interpreted as cell centers, but are not monotonically increasing or decreasing. This may lead to incorrectly calculated cell edges, in which case, please supply explicit cell edges to pcolormesh.
  pcm = ax.pcolormesh(X, Y, np.log10(VM_field), cmap=&#x27;inferno&#x27;, shading=&#x27;auto&#x27;)</pre>


{{< fig "notebooks/analyse-contraintes/fig-29-6.png" >}}


### Profil radial : la contrainte diverge en $r^{-0{,}455}$

Si on trace $\sigma_{VM}(r)$ le long d'un rayon partant du coin (par exemple bissectrice $\theta = 135°$), on observe une décroissance en loi puissance. En log-log, c'est une droite de pente $\lambda - 1 \approx -0{,}455$.

**Conséquence numérique** : le pic de Von Mises lu dans le calcul EF est essentiellement $\sigma_{VM}(r \sim h)$ où $h$ est la taille de maille au coin. Donc $\sigma_{max} \sim h^{\lambda - 1}$. **Plus on raffine, plus le pic monte. Sans limite.**

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# (3) Profil radial sur la bissectrice et étude de convergence simulée
fig, axes = plt.subplots(1, 2, figsize=(14, 5))

# (a) Profil radial
r_prof = np.logspace(-3, 0, 200)
theta_bis = 3*np.pi/4   # 135° dans le repère local (bissectrice)
VM_prof = williams_VM(r_prof, theta_bis)
axes[0].loglog(r_prof, VM_prof, lw=2)
# Droite théorique r^(lam-1)
axes[0].loglog(r_prof, VM_prof[0]*(r_prof/r_prof[0])**(lam-1), 'k--', alpha=0.5,
               label=f'pente théorique $r^{{{lam-1:.3f}}}$')
axes[0].set_xlabel('r (distance au coin)'); axes[0].set_ylabel(r'$\sigma_{VM}$')
axes[0].set_title('Profil radial sur la bissectrice (log-log)')
axes[0].grid(which='both', alpha=0.3); axes[0].legend()

# (b) Pic de Von Mises lu dans un calcul EF en fonction de la taille de maille
h_vals = np.array([0.5, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002])
sigma_pic = williams_VM(h_vals, theta_bis)  # approximation : pic à r ~ h
axes[1].loglog(h_vals, sigma_pic, 'o-', lw=2, color='crimson', label='Équerre (singularité)')
axes[1].axhline(3.0, color='green', ls='--', lw=2, label='Plaque trouée Kirsch ($K_t$=3, converge)')
axes[1].set_xlabel('taille de maille h au coin'); axes[1].set_ylabel(r'$\sigma_{VM,\,max}$ lu')
axes[1].set_title('Étude de convergence : régulier vs singulier')
axes[1].grid(which='both', alpha=0.3); axes[1].invert_xaxis(); axes[1].legend()
plt.tight_layout(); plt.show()

# Quelques valeurs numériques parlantes
print(f"Pic VM à h = 0.5  : {williams_VM(0.5,  theta_bis):.2f}")
print(f"Pic VM à h = 0.05 : {williams_VM(0.05, theta_bis):.2f}  (x{williams_VM(0.05,theta_bis)/williams_VM(0.5,theta_bis):.1f} en raffinant 10 fois)")
print(f"Pic VM à h = 0.005: {williams_VM(0.005,theta_bis):.2f}  (x{williams_VM(0.005,theta_bis)/williams_VM(0.5,theta_bis):.1f} en raffinant 100 fois)")
```

</details>


{{< fig "notebooks/analyse-contraintes/fig-31-7.png" >}}


<pre class="nb-out">Pic VM à h = 0.5  : 3.85
Pic VM à h = 0.05 : 10.98  (x2.9 en raffinant 10 fois)
Pic VM à h = 0.005: 31.34  (x8.1 en raffinant 100 fois)</pre>


**Lecture ingénieur** :

- Sur la plaque trouée (cas régulier), le pic converge vers la valeur exacte $K_t \sigma_\infty = 3$. C'est le comportement attendu d'un calcul EF bien posé.
- Sur l'équerre (cas singulier), le pic suit une droite en log-log de pente $-0{,}455$. **Il n'y a pas de plateau de convergence.** Doubler le maillage augmente le pic d'un facteur $2^{0{,}455} \approx 1{,}37$, à l'infini.

**Que faire en pratique sur une équerre ?**

1. **Mettre un congé.** Une équerre réelle a *toujours* un rayon de raccordement (pliage, usinage, fonderie). Mailler la géométrie nominale avec congé fait disparaître la singularité et donne un pic fini, convergent.
2. **Hot-spot stress.** Extrapoler la contrainte depuis deux points situés à $0{,}4 t$ et $1{,}0 t$ du coin (CIDECT, IIW pour les soudures). On évite la zone singulière et on garde une grandeur exploitable.
3. **Mécanique de la rupture.** Si la singularité est une vraie fissure (pas un coin), passer en intensité $K_I$ ou intégrale $J$ — grandeurs physiques convergentes même en présence de singularité.
4. **Submodelling avec congé.** Calcul global sur l'équerre à angle vif (rapide, robuste sur le reste de la pièce), puis sous-modèle local avec congé maillé fin pour le post-traitement du coin.

**À ne pas faire** : raffiner le maillage au coin jusqu'à "voir le pic se stabiliser". Il ne se stabilisera jamais. C'est la signature mathématique d'une singularité, pas un défaut numérique à corriger.

## 10. Synthèse : checklist de l'ingénieur

Avant de signer un rapport sur la base d'un calcul EF :

1. **Quel matériau ?** Ductile → Von Mises ou Tresca. Fragile / asymétrique → max principal $\sigma_1$, voire Mohr-Coulomb. Composite → critère de Tsai-Wu / Hashin.
2. **Regarder le tenseur, pas seulement Von Mises.** $\sigma_1$, $\sigma_3$, partie hydrostatique : ce sont des cartes complémentaires, pas un luxe.
3. **Identifier les zones de traction et de compression** séparément. La fatigue se nourrit de la traction.
4. **Toujours visualiser le résultat non moyenné** au moins une fois. Si les sauts entre éléments dépassent quelques % du pic, le maillage est insuffisant à cet endroit.
5. **Faire une étude de convergence** sur la grandeur d'intérêt (cf. notebook Richardson). Si elle diverge → singularité, refonte du modèle.
6. **Se méfier des angles vifs, charges ponctuelles, BC ponctuelles.** Le pic de contrainte y est artificiel.
7. **Vérifier la cohérence physique** : déformée plausible ? Réactions = chargement appliqué ? Ordres de grandeur ?

L'EF ne donne pas une vérité. Il donne une approximation, dont la qualité dépend du maillage, du choix d'éléments, des CL, et du critère de post-traitement. Le bon ingénieur est celui qui sait quelle question poser à ses cartes colorées avant d'y croire.
