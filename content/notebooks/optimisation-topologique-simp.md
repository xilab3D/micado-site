---
title: "Optimisation topologique 2D : la méthode SIMP"
description: "Notebook interactif MICADO : loi SIMP, compliance, critères d'optimalité, filtre anti-damier et poutre MBB calculée en direct dans le navigateur."
vue: "nb"
url: "/prototypes/optimisation-topologique-simp/"
notebook: "notebooks/optimisation-topologique-simp.ipynb"
labs_js: ["simp"]
dependances: ""
---

**SIMP** = *Solid Isotropic Material with Penalization*. C'est la méthode la plus utilisée pour faire de l'optimisation topologique : elle est simple à coder, elle converge bien, et c'est la base de presque tous les modules d'opti topo des logiciels de CAO modernes (Inspire, Fusion, Ansys, Abaqus...).

Ce notebook explique la méthode pas à pas, avec des exemples 2D, et finit par un cas concret (poutre MBB) sur un maillage fin. Toutes les références qui ont servies à construire ce Notebook sont disponibles à la fin du document. Les notiosn de fabricabilités de ce document sont relatives à un procédé de Fabrication Additive.

### Plan
1. Le problème : à quoi sert l'opti topo ?
2. Le modèle matériau SIMP
3. Formulation mathématique (minimisation de la compliance)
4. Mini-exemple à la main : une poutre à 2 éléments
5. Briques éléments finis 2D (élément Q4)
6. Méthode des critères d'optimalités + le filtre anti-damier
7. Implémentation complète
8. Cas concret : poutre MBB sur maillage 120×40
9. Étude paramétrique : rôle de `p`, `volfrac`, `rmin`

<details class="nb-code"><summary>Voir le code Python</summary>

```python
%matplotlib inline
# MERCI D EXECUTER CE SCRIPT D INITIALISATION
import numpy as np
import matplotlib.pyplot as plt
from scipy.sparse import coo_matrix, csc_matrix
from scipy.sparse.linalg import spsolve

plt.rcParams['figure.dpi'] = 110
plt.rcParams['image.cmap'] = 'gray_r'

print('Imports OK — numpy', np.__version__, '| matplotlib', plt.matplotlib.__version__)
```

</details>


### 1. Le problème

On part d'un domaine de conception $\Omega$ rempli de matière, avec :
- des conditions aux limites (encastrements, appuis),
- des chargements,
- une fraction volumique cible $f$ (ex : on veut garder 40 % de la matière).

**Question** : où placer la matière pour que la pièce soit **la plus rigide possible** sous le chargement donné, en n'utilisant qu'une fraction $f$ du volume ?

Mathématiquement on minimise la **compliance** $c = \mathbf{U}^T \mathbf{K} \mathbf{U}$ (énergie de déformation), ce qui revient à maximiser la rigidité.

**Variable d'optimisation** : on discrétise $\Omega$ par éléments finis et on attribue à chaque élément $e$ une **densité** $\rho_e \in [0, 1]$ :
- $\rho_e = 1$ → matière pleine,
- $\rho_e = 0$ → vide,
- valeurs intermédiaires → "matière grise", qu'on cherche à éliminer.

### 2. Le modèle matériau SIMP

L'idée centrale : on fait dépendre le module d'Young de chaque élément de sa densité par une **loi de puissance** :

$$E(\rho_e) = E_{\min} + \rho_e^{\,p} \,(E_0 - E_{\min})$$

où :
- $E_0$ est le module du matériau plein,
- $E_{\min}$ est un module résiduel très faible (ex : $10^{-9}\,E_0$) pour garder la matrice de rigidité inversible quand $\rho \to 0$,
- $p \geq 1$ est le **facteur de pénalisation** (typiquement $p = 3$).

**Pourquoi pénaliser ?** Si $p = 1$, on récupère un modèle linéaire (mélange de matière et de vide proportionnel) : l'optimum sera plein de zones grises à $\rho \approx 0.5$, qui ne sont pas fabricables. Avec $p > 1$, ces densités intermédiaires deviennent **inefficaces** (elles coûtent du volume mais rapportent peu de rigidité), donc l'algorithme les fait disparaître au profit d'une solution **0/1** (noir et blanc).

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Lancez le script pour visualiser : E(rho) pour différents p
rho = np.linspace(0, 1, 200)
fig, ax = plt.subplots(figsize=(6, 4))
for p in [1, 2, 3, 5]:
    ax.plot(rho, rho**p, label=f'p = {p}')
ax.set_xlabel(r'densité $\rho$')
ax.set_ylabel(r'$E(\rho)/E_0$')
ax.set_title('Loi SIMP : pénalisation des densités intermédiaires')
ax.legend()
ax.grid(alpha=0.3)
plt.show()
```

</details>


{{< lab "simp-loi" >}}


Sur la courbe : avec $p = 3$, une densité $\rho = 0.5$ ne donne que 12.5 % de la rigidité tout en consommant 50 % du volume. Donc l'outil d'optimisation préfère convertir cet élément en plein ou en vide.

### 3. Formulation mathématique

$$
\begin{aligned}
\min_{\boldsymbol{\rho}} \quad & c(\boldsymbol{\rho}) = \mathbf{U}^T \mathbf{K}(\boldsymbol{\rho}) \mathbf{U} = \sum_{e=1}^{N_e} E(\rho_e)\, \mathbf{u}_e^T \mathbf{k}_0 \mathbf{u}_e \\
\text{s.c.} \quad & \mathbf{K}(\boldsymbol{\rho}) \mathbf{U} = \mathbf{F} \\
& \frac{V(\boldsymbol{\rho})}{V_0} = \frac{1}{N_e}\sum_e \rho_e \leq f \\
& 0 \leq \rho_e \leq 1
\end{aligned}
$$

**Sensibilité** (gradient de la compliance par rapport à $\rho_e$) :

$$\frac{\partial c}{\partial \rho_e} = -p\,\rho_e^{p-1}\,(E_0 - E_{\min})\, \mathbf{u}_e^T \mathbf{k}_0 \mathbf{u}_e$$

C'est **toujours négatif** : ajouter de la matière fait toujours baisser la compliance (la pièce devient plus rigide). C'est la contrainte de volume qui empêche de mettre $\rho = 1$ partout.

Sensibilité du volume : $\partial V / \partial \rho_e = 1/N_e$ (chaque élément compte également).

### 4. Mini-exemple reproductible analytiquement : poutre 2 éléments

Pour fixer les idées, prenons une **poutre console à deux éléments** en série :

```
  [encastré] —[élément 1, ρ₁]— ● —[élément 2, ρ₂]— ● ← F
```

Chaque élément 1D a une raideur $k_e = E(\rho_e)\, A / L = \rho_e^p \, k_0$ avec $k_0 = E_0 A / L$. Pour deux ressorts en série soumis à une force $F$ à l'extrémité libre, le déplacement de l'extrémité vaut

$$u = F\left(\frac{1}{k_1} + \frac{1}{k_2}\right) = \frac{F}{k_0}\left(\frac{1}{\rho_1^p} + \frac{1}{\rho_2^p}\right)$$

et la compliance $c = F\,u$. Avec une contrainte $\rho_1 + \rho_2 = 1$ (on ne peut remplir que la moitié), cherchons numériquement quelle répartition minimise $c$.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Lancez le script pour visualiser les courbes de compiance vs répartition et sensibilité
F, k0 = 1.0, 1.0
rho1 = np.linspace(0.05, 0.95, 200)
rho2 = 1.0 - rho1

fig, axes = plt.subplots(1, 2, figsize=(11, 4))
for p in [1, 3]:
    c = F**2 / k0 * (1/rho1**p + 1/rho2**p)
    axes[0].plot(rho1, c, label=f'p = {p}')
axes[0].set_xlabel(r'$\rho_1$  (et $\rho_2 = 1 - \rho_1$)')
axes[0].set_ylabel('compliance c')
axes[0].set_title('Compliance vs répartition (volume fixé)')
axes[0].legend(); axes[0].grid(alpha=0.3)
axes[0].set_ylim(0, 30)

# Sensibilité dc/drho1 - dc/drho2 (effet d'un transfert de matière de 2 vers 1)
for p in [1, 3]:
    dc1 = -p * rho1**(p-1) * (F/(rho1**p))**2  # qualitatif
    axes[1].plot(rho1, -p * F**2/k0 / rho1**(p+1), label=f'$\\partial c/\\partial\\rho_1$, p={p}')
axes[1].set_xlabel(r'$\rho_1$')
axes[1].set_title('Sensibilité (toujours négative)')
axes[1].set_ylim(-50, 0); axes[1].legend(); axes[1].grid(alpha=0.3)
plt.tight_layout(); plt.show()

# Optimum numérique
for p in [1, 3]:
    c = F**2/k0 * (1/rho1**p + 1/rho2**p)
    i = np.argmin(c)
    print(f'p={p} : optimum à ρ1 = {rho1[i]:.3f}, ρ2 = {rho2[i]:.3f}, c = {c[i]:.3f}')
```

</details>


{{< fig "notebooks/optimisation-topologique-simp/fig-08-1.png" >}}


<pre class="nb-out">p=1 : optimum à ρ1 = 0.498, ρ2 = 0.502, c = 4.000
p=3 : optimum à ρ1 = 0.498, ρ2 = 0.502, c = 16.002</pre>


Quel que soit $p$, l'optimum est ρ₁ = ρ₂ = 0.5 (c'est symétrique : les deux éléments portent la même tension dans une poutre en série). C'est un cas trivial — il devient intéressant quand on a beaucoup d'éléments en 2D, et que la **distribution spatiale** de la matière n'est pas évidente.

### 5. Briques éléments finis 2D — l'élément Q4

Pour les exemples 2D on utilise un élément **quadrangle bilinéaire** (Q4) à 4 nœuds, en contraintes planes. Chaque élément est carré, de côté unité, avec module d'Young $E_0 = 1$ et un coefficient de Poisson $\nu = 0{,}3$.

La matrice de rigidité élémentaire $\mathbf{k}_0$ (8×8 — 2 ddl par nœud) ne dépend que de la géométrie (carré unité) et du matériau de référence. Elle s'exprime analytiquement :

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Lancez le script our initialiser la matrice K
def element_stiffness(E=1.0, nu=0.3):
    """Matrice de rigidité 8x8 d'un élément Q4 unité, contraintes planes."""
    k = np.array([1/2 - nu/6, 1/8 + nu/8, -1/4 - nu/12, -1/8 + 3*nu/8,
                  -1/4 + nu/12, -1/8 - nu/8, nu/6, 1/8 - 3*nu/8])
    KE = E / (1 - nu**2) * np.array([
        [k[0], k[1], k[2], k[3], k[4], k[5], k[6], k[7]],
        [k[1], k[0], k[7], k[6], k[5], k[4], k[3], k[2]],
        [k[2], k[7], k[0], k[5], k[6], k[3], k[4], k[1]],
        [k[3], k[6], k[5], k[0], k[7], k[2], k[1], k[4]],
        [k[4], k[5], k[6], k[7], k[0], k[1], k[2], k[3]],
        [k[5], k[4], k[3], k[2], k[1], k[0], k[7], k[6]],
        [k[6], k[3], k[4], k[1], k[2], k[7], k[0], k[5]],
        [k[7], k[2], k[1], k[4], k[3], k[6], k[5], k[0]],
    ])
    return KE

KE = element_stiffness()
print(f'Matrice élémentaire 8x8 — symétrique : {np.allclose(KE, KE.T)}')
print(f'Trace = {np.trace(KE):.3f},  rang = {np.linalg.matrix_rank(KE)} (3 modes rigides : tx, ty, rot)')
```

</details>


<pre class="nb-out">Matrice élémentaire 8x8 — symétrique : True
Trace = 3.956,  rang = 5 (3 modes rigides : tx, ty, rot)</pre>


**Convention de numérotation** (on reprend celle définie Sigmund (voir ref), qui a fait le code MATLAB de référence en 99 lignes en 2001) :
- les nœuds sont numérotés colonne par colonne, de haut en bas, à partir du coin haut-gauche ;
- les éléments dans le même ordre ;
- pour un maillage `nelx × nely`, l'élément `(elx, ely)` a pour nœuds (TG, BG, BD, TD) les indices :
  - $n_1 = (n_{ely}+1) \cdot e_{lx} + e_{ly}$
  - $n_2 = (n_{ely}+1) \cdot (e_{lx}+1) + e_{ly}$
  - et chaque nœud porte 2 ddl ($u_x, u_y$).

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Lancez le script pour construire la matrice de connectivité
def build_edofMat(nelx, nely):
    """Matrice de connectivité : pour chaque élément, les 8 ddl globaux."""
    edofMat = np.zeros((nelx * nely, 8), dtype=int)
    for elx in range(nelx):
        for ely in range(nely):
            el = elx * nely + ely
            n1 = (nely + 1) * elx + ely      # noeud haut-gauche
            n2 = (nely + 1) * (elx + 1) + ely  # noeud haut-droit
            edofMat[el] = [2*n1, 2*n1+1, 2*n2, 2*n2+1,
                            2*n2+2, 2*n2+3, 2*n1+2, 2*n1+3]
    return edofMat

# Vérification rapide sur un mini-maillage 3x2
edof = build_edofMat(3, 2)
print('edofMat pour un maillage 3x2 (6 éléments) :')
print(edof)
```

</details>


<pre class="nb-out">edofMat pour un maillage 3x2 (6 éléments) :
[[ 0  1  6  7  8  9  2  3]
 [ 2  3  8  9 10 11  4  5]
 [ 6  7 12 13 14 15  8  9]
 [ 8  9 14 15 16 17 10 11]
 [12 13 18 19 20 21 14 15]
 [14 15 20 21 22 23 16 17]]</pre>


```
## Ce texte est au format code
```

### 6. Méthode des critères d'optimalités + le filtre

#### 6.1 Méthode des critères d'optimalités (OC)

Pour mettre à jour les densités, on utilise un schéma heuristique inventé par Bendsøe (1989). L'idée : à chaque itération, on déplace $\rho_e$ proportionnellement à la racine de la sensibilité ré-échelonnée par un multiplicateur de Lagrange $\lambda$ qui assure la contrainte de volume.

$$\rho_e^{\text{new}} = \max\!\left(0,\; \max\!\left(\rho_e - m,\; \min\!\left(1,\; \min\!\left(\rho_e + m,\; \rho_e \sqrt{\tfrac{-\partial c/\partial \rho_e}{\lambda \,\partial V/\partial \rho_e}}\right)\right)\right)\right)$$

avec $m \approx 0.2$ (move limit). $\lambda$ se trouve par dichotomie pour satisfaire la contrainte de volume.

#### 6.2 Le filtre — pour éviter le damier

Sans précaution, l'algorithme produit un motif en **damier** : une alternance d'éléments pleins et vides qui exploite un artefact de l'élément Q4 (il y est artificiellement très rigide). C'est non-physique. Pire, la solution dépend du maillage : raffiner produit des structures de plus en plus fines.

**Solution standard** (Sigmund) : un **filtre de sensibilité** qui, avant la mise à jour, lisse le gradient sur un voisinage de rayon `rmin` :

$$\widetilde{\frac{\partial c}{\partial \rho_e}} = \frac{1}{\rho_e \sum_f H_{ef}} \sum_f H_{ef}\, \rho_f\, \frac{\partial c}{\partial \rho_f}$$

avec $H_{ef} = \max(0,\, r_{\min} - \text{dist}(e,f))$. C'est l'opération qu'on encode dans une matrice creuse $H$.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Lancez le script our initialiser OC et le filtre
def build_filter(nelx, nely, rmin):
    """Matrice de filtre H et somme des poids par ligne Hs."""
    nfilter = int(nelx*nely*((2*(np.ceil(rmin)-1)+1)**2))
    iH = np.zeros(nfilter); jH = np.zeros(nfilter); sH = np.zeros(nfilter)
    cc = 0
    for i in range(nelx):
        for j in range(nely):
            row = i*nely + j
            kk1 = int(max(i - (np.ceil(rmin)-1), 0))
            kk2 = int(min(i + np.ceil(rmin), nelx))
            ll1 = int(max(j - (np.ceil(rmin)-1), 0))
            ll2 = int(min(j + np.ceil(rmin), nely))
            for k in range(kk1, kk2):
                for l in range(ll1, ll2):
                    col = k*nely + l
                    fac = rmin - np.sqrt((i-k)**2 + (j-l)**2)
                    iH[cc] = row; jH[cc] = col; sH[cc] = max(0.0, fac)
                    cc += 1
    H = coo_matrix((sH[:cc], (iH[:cc], jH[:cc])), shape=(nelx*nely, nelx*nely)).tocsc()
    Hs = np.asarray(H.sum(axis=1)).flatten()
    return H, Hs

def oc_update(x, dc, dv, volfrac, nelx, nely):
    """Mise à jour OC : trouve lambda par dichotomie, retourne x_new."""
    l1, l2, move = 0.0, 1e9, 0.2
    while (l2 - l1) / max(l1 + l2, 1e-9) > 1e-3:
        lmid = 0.5 * (l1 + l2)
        xnew = np.maximum(0.0, np.maximum(x - move,
               np.minimum(1.0, np.minimum(x + move,
               x * np.sqrt(np.maximum(-dc / dv / lmid, 0.0))))))
        if xnew.sum() - volfrac * nelx * nely > 0:
            l1 = lmid
        else:
            l2 = lmid
    return xnew
```

</details>


### 7. Implémentation complète

On rassemble tout dans une fonction `topopt(nelx, nely, volfrac, p, rmin, bc='mbb')`. À chaque itération :
1. Assembler $\mathbf{K}(\boldsymbol{\rho})$,
2. Résoudre $\mathbf{K} \mathbf{U} = \mathbf{F}$ (avec ddl libres),
3. Calculer compliance et sensibilités,
4. Filtrer les sensibilités,
5. Mise à jour OC,
6. Itérer jusqu'à convergence.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def topopt(nelx, nely, volfrac=0.4, p=3.0, rmin=1.5, bc='mbb',
           max_iter=80, tol=0.01, verbose=True, plot_every=0):
    """
    Optimisation topologique 2D par SIMP + OC + filtre de sensibilité.

    bc : 'mbb' (poutre MBB demi-modèle), 'cantilever', ou 'short_cantilever'.
    Retourne (x, history) où history = [(iter, compliance, change), ...].
    """
    Emin, E0, nu = 1e-9, 1.0, 0.3
    ndof = 2 * (nelx + 1) * (nely + 1)

    KE = element_stiffness(E0, nu)
    edofMat = build_edofMat(nelx, nely)
    iK = np.kron(edofMat, np.ones((8, 1))).flatten().astype(int)
    jK = np.kron(edofMat, np.ones((1, 8))).flatten().astype(int)

    H, Hs = build_filter(nelx, nely, rmin)

    # --- Conditions aux limites & chargement ---
    F = np.zeros(ndof); fixed = []
    if bc == 'mbb':
        # Demi-poutre MBB : F vers le bas en haut-gauche, symétrie à gauche, appui en bas-droite
        F[1] = -1.0
        fixed = list(range(0, 2*(nely+1), 2))                  # ux=0 sur bord gauche
        fixed += [2*(nelx+1)*(nely+1) - 1]                     # uy=0 noeud bas-droite
    elif bc == 'cantilever':
        # Encastrement complet à gauche, F vers le bas au coin droit milieu
        F[2*(nelx+1)*(nely+1) - 2*(nely//2) - 1] = -1.0
        fixed = list(range(0, 2*(nely+1)))                     # ux=uy=0 sur tout le bord gauche
    elif bc == 'short_cantilever':
        F[2*(nelx+1)*(nely+1) - 1] = -1.0                      # F en bas-droite
        fixed = list(range(0, 2*(nely+1)))
    else:
        raise ValueError(f'bc inconnu : {bc}')
    free = np.setdiff1d(np.arange(ndof), fixed)

    # --- Initialisation ---
    x = volfrac * np.ones(nely * nelx)
    history = []

    for it in range(1, max_iter + 1):
        # 1. Assemblage K
        E_e = Emin + x**p * (E0 - Emin)
        sK = (KE.flatten()[:, None] * E_e[None, :]).flatten(order='F')
        K = coo_matrix((sK, (iK, jK)), shape=(ndof, ndof)).tocsc()
        K = (K + K.T) / 2.0  # symétriser (résidus numériques)

        # 2. Résolution
        U = np.zeros(ndof)
        U[free] = spsolve(K[free, :][:, free], F[free])

        # 3. Compliance et sensibilités
        ce = np.einsum('ij,jk,ik->i', U[edofMat], KE, U[edofMat])
        compliance = (E_e * ce).sum()
        dc = -p * x**(p-1) * (E0 - Emin) * ce
        dv = np.ones_like(x)

        # 4. Filtrage des sensibilités (formulation Sigmund)
        dc = np.asarray(H @ (x * dc) / Hs / np.maximum(1e-3, x))

        # 5. Mise à jour OC
        x_new = oc_update(x, dc, dv, volfrac, nelx, nely)
        change = np.max(np.abs(x_new - x))
        x = x_new

        history.append((it, compliance, change))
        if verbose and (it % 5 == 0 or it == 1):
            print(f'  it {it:3d} | c = {compliance:8.3f} | vol = {x.mean():.3f} | Δx = {change:.4f}')
        if plot_every and it % plot_every == 0:
            plt.figure(figsize=(6, 6*nely/nelx))
            plt.imshow(-x.reshape(nelx, nely).T, vmin=-1, vmax=0)
            plt.title(f'iter {it} — c = {compliance:.2f}')
            plt.axis('off'); plt.show()
        if change < tol:
            if verbose: print(f'  → convergé à it {it}')
            break

    return x.reshape(nelx, nely).T, history
```

</details>


#### Test rapide sur un petit maillage

<details class="nb-code"><summary>Voir le code Python</summary>

```python
x, hist = topopt(nelx=60, nely=20, volfrac=0.5, p=3.0, rmin=1.5,
                  bc='mbb', max_iter=60, verbose=True)

fig, ax = plt.subplots(figsize=(9, 3))
ax.imshow(-x, vmin=-1, vmax=0)
ax.set_title('MBB 60×20 — résultat')
ax.axis('off'); plt.show()
```

</details>


{{< lab "topopt" >}}


On reconnaît la silhouette en "arche" caractéristique de la poutre MBB. La symétrie est respectée : on n'a calculé que la moitié gauche, l'autre moitié est l'image miroir.

### 8. Cas concret : MBB 120×40 + suivi de la convergence

<details class="nb-code"><summary>Voir le code Python</summary>

```python
x, hist = topopt(nelx=120, nely=40, volfrac=0.4, p=3.0, rmin=2.4,
                  bc='mbb', max_iter=120, verbose=True)

iters = [h[0] for h in hist]; compl = [h[1] for h in hist]; chg = [h[2] for h in hist]
fig, axes = plt.subplots(1, 2, figsize=(13, 4),
                          gridspec_kw={'width_ratios': [3, 2]})
axes[0].imshow(-x, vmin=-1, vmax=0)
axes[0].set_title(f'MBB 120×40, vol=40 %, p=3, rmin=2.4 — c = {compl[-1]:.1f}')
axes[0].axis('off')

ax2 = axes[1]; ax2b = ax2.twinx()
ax2.plot(iters, compl, 'C0-', label='compliance')
ax2b.plot(iters, chg, 'C3--', label='Δx max')
ax2.set_xlabel('itération'); ax2.set_ylabel('compliance', color='C0')
ax2b.set_ylabel('Δx max', color='C3'); ax2b.set_yscale('log')
ax2.set_title('Convergence'); ax2.grid(alpha=0.3)
plt.tight_layout(); plt.show()
```

</details>


<pre class="nb-out">  it   1 | c = 2005.553 | vol = 0.400 | Δx = 0.2000</pre>


<pre class="nb-out">  it   5 | c =  522.212 | vol = 0.400 | Δx = 0.2000</pre>


<pre class="nb-out">  it  10 | c =  388.751 | vol = 0.400 | Δx = 0.2000</pre>


<pre class="nb-out">  it  15 | c =  275.206 | vol = 0.400 | Δx = 0.2000</pre>


<pre class="nb-out">  it  20 | c =  258.218 | vol = 0.400 | Δx = 0.1173</pre>


<pre class="nb-out">  it  25 | c =  253.733 | vol = 0.400 | Δx = 0.1385</pre>


<pre class="nb-out">  it  30 | c =  250.798 | vol = 0.400 | Δx = 0.0346</pre>


<pre class="nb-out">  it  35 | c =  250.840 | vol = 0.400 | Δx = 0.0261</pre>


<pre class="nb-out">  it  40 | c =  250.886 | vol = 0.400 | Δx = 0.0244</pre>


<pre class="nb-out">  it  45 | c =  250.769 | vol = 0.400 | Δx = 0.0211</pre>


<pre class="nb-out">  it  50 | c =  250.713 | vol = 0.400 | Δx = 0.0196</pre>


<pre class="nb-out">  it  55 | c =  250.623 | vol = 0.400 | Δx = 0.0179</pre>


<pre class="nb-out">  it  60 | c =  250.488 | vol = 0.400 | Δx = 0.0161</pre>


<pre class="nb-out">  it  65 | c =  250.176 | vol = 0.400 | Δx = 0.0164</pre>


<pre class="nb-out">  it  70 | c =  250.070 | vol = 0.400 | Δx = 0.0161</pre>


<pre class="nb-out">  it  75 | c =  250.004 | vol = 0.400 | Δx = 0.0150</pre>


<pre class="nb-out">  it  80 | c =  250.095 | vol = 0.400 | Δx = 0.0155</pre>


<pre class="nb-out">  it  85 | c =  249.819 | vol = 0.400 | Δx = 0.0154</pre>


<pre class="nb-out">  it  90 | c =  249.604 | vol = 0.400 | Δx = 0.0162</pre>


<pre class="nb-out">  it  95 | c =  249.502 | vol = 0.400 | Δx = 0.0117</pre>


<pre class="nb-out">  it 100 | c =  249.456 | vol = 0.400 | Δx = 0.0099
  → convergé à it 100</pre>


{{< fig "notebooks/optimisation-topologique-simp/fig-21-2.png" >}}


Sur la courbe de convergence, on observe la signature typique de l'opti topo :
- une **chute rapide** de la compliance dans les 10-15 premières itérations (la matière se redistribue grossièrement),
- un **plateau** où la topologie se stabilise mais les frontières s'affinent,
- la variation max $\Delta x$ décroît en log : la solution se "binarise".

### 9. Étude paramétrique

#### 9.1 Effet du facteur de pénalisation `p`

<details class="nb-code"><summary>Voir le code Python</summary>

```python
fig, axes = plt.subplots(1, 4, figsize=(16, 3))
for ax, p in zip(axes, [1.0, 2.0, 3.0, 5.0]):
    x, _ = topopt(80, 30, volfrac=0.4, p=p, rmin=2.0, bc='mbb',
                  max_iter=70, verbose=False)
    ax.imshow(-x, vmin=-1, vmax=0)
    ax.set_title(f'p = {p}'); ax.axis('off')
plt.suptitle('Effet de la pénalisation : p=1 → gris, p=3 → 0/1 propre, p=5 → risque optima locaux',
             y=1.05); plt.tight_layout(); plt.show()
```

</details>


{{< fig "notebooks/optimisation-topologique-simp/fig-23-3.png" >}}


- **p = 1** : pas de pénalisation → solution "grise" (mélange continu), inexploitable pour la fab.
- **p = 3** : compromis classique recommandé par Bendsøe & Sigmund.
- **p ≥ 5** : pénalisation très forte, peut bloquer dans des optima locaux. En pratique on fait souvent un **continuation** : démarrer à p=1 puis augmenter progressivement.

#### 9.2 Effet de la fraction volumique

<details class="nb-code"><summary>Voir le code Python</summary>

```python
fig, axes = plt.subplots(1, 4, figsize=(16, 3))
for ax, vf in zip(axes, [0.2, 0.3, 0.5, 0.7]):
    x, _ = topopt(80, 30, volfrac=vf, p=3.0, rmin=2.0, bc='mbb',
                  max_iter=70, verbose=False)
    ax.imshow(-x, vmin=-1, vmax=0)
    ax.set_title(f'vol = {vf*100:.0f} %'); ax.axis('off')
plt.suptitle('Plus de volume → structure plus massive, moins évidée', y=1.05)
plt.tight_layout(); plt.show()
```

</details>


{{< fig "notebooks/optimisation-topologique-simp/fig-25-4.png" >}}


#### 9.3 Effet du rayon de filtre `rmin` (contrôle d'épaisseur min)

<details class="nb-code"><summary>Voir le code Python</summary>

```python
fig, axes = plt.subplots(1, 4, figsize=(16, 3))
for ax, rmin in zip(axes, [1.2, 2.0, 3.5, 6.0]):
    x, _ = topopt(120, 40, volfrac=0.4, p=3.0, rmin=rmin, bc='mbb',
                  max_iter=80, verbose=False)
    ax.imshow(-x, vmin=-1, vmax=0)
    ax.set_title(f'rmin = {rmin}'); ax.axis('off')
plt.suptitle('rmin petit → barres fines (risque damier) ; rmin grand → membrures épaisses', y=1.05)
plt.tight_layout(); plt.show()
```

</details>


{{< fig "notebooks/optimisation-topologique-simp/fig-27-5.png" >}}


Le filtre joue le rôle de **contrainte d'épaisseur minimum implicite** : c'est ce qui rend la solution indépendante du maillage et fabricable. En pratique, `rmin` se choisit en fonction du procédé de fabrication (taille du buse en FDM, taille du laser en SLM, etc.) plutôt qu'arbitrairement.

#### 9.4 Une autre condition : le cantilever (encastré-libre)

<details class="nb-code"><summary>Voir le code Python</summary>

```python
x, _ = topopt(120, 60, volfrac=0.4, p=3.0, rmin=2.4,
              bc='cantilever', max_iter=100, verbose=False)
fig, ax = plt.subplots(figsize=(10, 5))
ax.imshow(-x, vmin=-1, vmax=0)
ax.set_title('Cantilever : encastré à gauche, F au milieu de l\'arête droite, vol=40 %')
ax.axis('off'); plt.show()
```

</details>


{{< fig "notebooks/optimisation-topologique-simp/fig-29-6.png" >}}


On retrouve la structure en treillis  caractéristique : des membrures principales le long des trajectoires de contrainte principale, des renforts secondaires en triangulation. Cela se rapproche de ce que produit la nature pour des pièces sollicitées en flexion (os trabéculaire, branches d'arbres).

### Pour aller plus loin

Cette implémentation est basées sur les codes de référence (Sigmund 99 lines 2001, 88 lines 2011, version Python d'Andreassen et al. 2011). À partir de là, plusieurs extensions classiques :

- **Filtre de densité** (Bourdin) au lieu du filtre de sensibilité — meilleur cadre théorique, identique en pratique.
- **Projection de Heaviside** pour binariser plus agressivement et obtenir des frontières nettes.
- **Opti multi-cas de chargement** : compliance moyenne sur plusieurs $\mathbf{F}_i$.
- **Contraintes mécaniques** intégration d'une limite de contraintes locale à ne pas dépasser
- **Opti pour la fabrication additive** : contraintes d'angle de surplomb, surfaces auto-portantes.
- **Méthodes alternatives** : level-set, ESO/BESO, phase-field.
- **3D** : remplacer Q4 par H8 (hexaèdre 8 nœuds), même algorithme. Le coût numérique est plus iportant, on passe en solveur multigrille ou itératif (CG préconditionné).

**Références** :
- M.P. Bendsøe & O. Sigmund, *Topology Optimization: Theory, Methods and Applications*, Springer, 2003.
- O. Sigmund, *A 99 line topology optimization code written in Matlab*, Struct. Multidisc. Optim., 2001.
- E. Andreassen et al., *Efficient topology optimization in MATLAB using 88 lines of code*, 2011.
- N. Aage et al., implémentations Python ouvertes (TopOpt.dtu.dk).
