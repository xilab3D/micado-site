---
title: "La méthode des éléments finis pas à pas en 1D"
description: "Notebook interactif MICADO : barre élastique 1D, forme faible, fonctions chapeaux, assemblage, comparaison analytique et convergence en h²."
vue: "nb"
url: "/prototypes/elements-finis-1d/"
notebook: "notebooks/elements-finis-1d.ipynb"
labs_js: ["ef1d"]
dependances: ""
---

Ce notebook explique la **méthode des éléments finis (FEM)** sur le cas le plus simple possible : une barre élastique 1D. L'objectif n'est pas la performance — c'est de comprendre **chaque étape nécessaire** entre une équation différentielle et un solveur numérique.

Plan :
1. Le problème physique : barre élastique sous charge
2. Forme forte (l'EDP) → forme faible (IPP)
3. Discrétisation : maillage et fonctions chapeaux
4. Matrice élémentaire — dérivée à la main
5. Assemblage + conditions aux limites
6. Implémentation complète
7. Exemple : charge répartie + comparaison avec la solution analytique
8. Étude de convergence en maillage
9. Bonus : la même fonction résout l'équation de la chaleur 1D

Pré-requis : un peu de calcul intégral et un soupçon d'algèbre linéaire. Pas besoin d'avoir fait des EF avant.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
%matplotlib inline
# MERCI D EXECUTER CE SCRIPT D INITIALISATION
import numpy as np
import matplotlib.pyplot as plt

plt.rcParams['figure.dpi'] = 110
print('Imports OK')
```

</details>


## 1. Le problème

Une barre élastique de longueur $L$, section $A$, module d'Young $E$ :

```
  ║                                               
  ║====[==========================]→ F
  ║   x=0       q(x)            x=L
encastré         charge répartie  force ponctuelle
```

On cherche le **champ de déplacement axial** $u(x)$ de chaque point de la barre.

### Notation
- $u(x)$ : déplacement axial du point $x$
- $\varepsilon(x) = u'(x)$ : déformation
- $\sigma(x) = E\,\varepsilon(x) = E\,u'(x)$ : contrainte
- $N(x) = A\,\sigma(x) = E A\,u'(x)$ : effort normal
- $q(x)$ : charge linéique appliquée (en N/m)
- $F$ : force ponctuelle à l'extrémité libre (en N)

## 2. Forme forte → forme faible

### Équation d'équilibre (forme forte)

L'équilibre d'un tronçon $[x, x+dx]$ donne $N(x+dx) - N(x) + q(x)\,dx = 0$, soit :

$$\boxed{\;-\frac{d}{dx}\!\left(EA\,\frac{du}{dx}\right) = q(x), \quad 0 < x < L\;}$$

avec **conditions aux limites** :
- $u(0) = 0$ (encastrement) — c'est une CL **de Dirichlet** (sur la valeur)
- $EA\,u'(L) = F$ (effort imposé) — c'est une CL **de Neumann** (sur la dérivée)

### Pourquoi passer en forme faible ?

La forme forte demande $u$ deux fois dérivable. Or les solutions FEM seront **linéaires par morceaux** — pas dérivables aux nœuds ! On affaiblit donc l'équation en la multipliant par une **fonction test** $v(x)$ et en intégrant par parties :

$$\int_0^L \!\!-\!\frac{d}{dx}(EA u')\, v\, dx = \int_0^L q\, v\, dx$$

IPP du membre de gauche :

$$\underbrace{\big[-EA u'\, v\big]_0^L}_{\text{termes de bord}} + \int_0^L EA\,u'\,v'\,dx = \int_0^L q\, v\, dx$$

On choisit $v$ tel que $v(0) = 0$ (pour faire disparaître la CL Dirichlet). Avec $EA u'(L) = F$ :

$$\boxed{\;\int_0^L EA\,u'\,v'\,dx = \int_0^L q\,v\,dx + F\,v(L)\;}$$

C'est la **forme faible** (ou variationnelle). Avantages :
- $u$ et $v$ ne sont plus dérivés que **une seule fois** → linéaires par morceaux suffisent ;
- la CL de Neumann a été **absorbée** dans le second membre (CL dite "naturelle") ;
- la CL de Dirichlet est imposée par le choix de l'espace ($v(0)=0$, $u(0)=0$).

## 3. Discrétisation : maillage et fonctions chapeaux

On découpe $[0, L]$ en $n$ éléments avec $n+1$ nœuds : $0 = x_0 < x_1 < \dots < x_n = L$, longueurs $h_e = x_{e+1} - x_e$.

**Approximation** : on cherche $u_h(x) = \sum_{j=0}^{n} u_j\, N_j(x)$ où $u_j$ est la valeur (inconnue) au nœud $j$, et $N_j$ est la **fonction chapeau** :

$$N_j(x) = \begin{cases} (x - x_{j-1})/h_{j-1} & \text{si } x \in [x_{j-1}, x_j] \\ (x_{j+1} - x)/h_j & \text{si } x \in [x_j, x_{j+1}] \\ 0 & \text{ailleurs}\end{cases}$$

Propriété clé : $N_j(x_i) = \delta_{ij}$ (vaut 1 au nœud $j$, 0 partout ailleurs aux nœuds). Donc $u_h(x_i) = u_i$ : les inconnues sont **les valeurs nodales** elles-mêmes.

On choisit aussi les fonctions test $v$ dans la même base : c'est la **méthode de Galerkin**.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Visualisation des fonctions chapeaux
L, n = 1.0, 5
nodes = np.linspace(0, L, n+1)
x = np.linspace(0, L, 500)

fig, ax = plt.subplots(figsize=(9, 3.5))
for j in range(n+1):
    Nj = np.zeros_like(x)
    if j > 0:
        m = (x >= nodes[j-1]) & (x <= nodes[j])
        Nj[m] = (x[m] - nodes[j-1]) / (nodes[j] - nodes[j-1])
    if j < n:
        m = (x >= nodes[j]) & (x <= nodes[j+1])
        Nj[m] = (nodes[j+1] - x[m]) / (nodes[j+1] - nodes[j])
    ax.plot(x, Nj, label=f'$N_{j}$')
ax.scatter(nodes, np.ones_like(nodes), color='k', zorder=5, s=30)
for j, xn in enumerate(nodes):
    ax.annotate(f'$x_{j}$', (xn, -0.08), ha='center')
ax.set_xlabel('x'); ax.set_ylabel('$N_j(x)$')
ax.set_title(f'Les {n+1} fonctions chapeaux pour {n} éléments')
ax.legend(loc='upper right', ncol=3); ax.grid(alpha=0.3)
ax.set_ylim(-0.15, 1.2); plt.show()
```

</details>


{{< lab "chapeaux" >}}


## 4. Matrice élémentaire — dérivation à la main

On injecte $u_h = \sum_j u_j N_j$ et on prend $v = N_i$ dans la forme faible :

$$\sum_j u_j \underbrace{\int_0^L EA\, N_i'\, N_j'\, dx}_{K_{ij}} = \underbrace{\int_0^L q\, N_i\, dx + F\, N_i(L)}_{f_i}$$

soit $\mathbf{K}\mathbf{u} = \mathbf{f}$ avec $\mathbf{K}$ matrice $(n+1)\times(n+1)$ symétrique.

### Calcul élément par élément

Sur l'élément $e = [x_e, x_{e+1}]$ de longueur $h_e$, seules deux fonctions chapeaux sont non nulles : $N_e$ et $N_{e+1}$. Localement :

$$N_e(x) = \frac{x_{e+1} - x}{h_e}, \quad N_{e+1}(x) = \frac{x - x_e}{h_e}$$

Les dérivées sont **constantes** sur l'élément :

$$N_e'(x) = -\frac{1}{h_e}, \quad N_{e+1}'(x) = +\frac{1}{h_e}$$

Donc la **matrice élémentaire** (2×2) est :

$$\mathbf{k}_e = \int_{x_e}^{x_{e+1}} EA \begin{pmatrix} N_e' \\ N_{e+1}' \end{pmatrix} \begin{pmatrix} N_e' & N_{e+1}' \end{pmatrix} dx = \frac{EA}{h_e} \begin{pmatrix} 1 & -1 \\ -1 & 1\end{pmatrix}$$

C'est exactement la matrice de raideur d'un **ressort** de raideur $EA/h_e$ — ce qui est rassurant : un élément de barre se comporte effectivement comme un ressort !

### Vecteur force élémentaire

Pour une charge $q(x) \approx q_e$ (constante par élément, prise au milieu) :

$$\mathbf{f}_e = \int_{x_e}^{x_{e+1}} q_e \begin{pmatrix} N_e \\ N_{e+1}\end{pmatrix} dx = \frac{q_e\, h_e}{2}\begin{pmatrix} 1 \\ 1 \end{pmatrix}$$

(la charge se répartit également aux deux nœuds — encore intuitif).

## 5. Assemblage et conditions aux limites

**Assemblage** : on construit $\mathbf{K}$ globale en ajoutant chaque $\mathbf{k}_e$ aux lignes/colonnes correspondant aux nœuds $(e, e+1)$ de cet élément. Idem pour $\mathbf{f}$.

Pour 3 éléments (4 nœuds), avec $k_e = EA/h_e$ :

$$\mathbf{K} = \begin{pmatrix} k_0 & -k_0 & 0 & 0 \\ -k_0 & k_0+k_1 & -k_1 & 0 \\ 0 & -k_1 & k_1+k_2 & -k_2 \\ 0 & 0 & -k_2 & k_2 \end{pmatrix}$$

Matrice **tridiagonale**, **symétrique**, mais singulière (mode rigide : translation globale). On la rend inversible via les CL.

**CL Dirichlet** $u_0 = 0$ : on **supprime la 1ʳᵉ ligne et 1ʳᵉ colonne** (technique simple, équivalente à fixer $u_0$).

**CL Neumann** $F$ en $x=L$ : déjà dans le second membre — on ajoute $F$ au dernier ddl (puisque $N_n(L) = 1$).

## 6. Implémentation

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def solve_bar(L, EA, n_elements, q_func=lambda x: 0.0, F_tip=0.0):
    """
    Résout -d/dx(EA du/dx) = q(x) sur [0, L]
    avec u(0) = 0 (encastré) et EA u'(L) = F_tip (force à droite).

    Retourne (nodes, u) — valeurs de u aux nœuds du maillage uniforme.
    """
    # 1. Maillage
    nodes = np.linspace(0, L, n_elements + 1)
    h = np.diff(nodes)              # longueurs des éléments
    N = n_elements + 1              # nb de nœuds = nb de ddl

    # 2. Allocation
    K = np.zeros((N, N))
    f = np.zeros(N)

    # 3. Boucle d'assemblage
    for e in range(n_elements):
        # Matrice élémentaire
        ke = EA / h[e] * np.array([[1.0, -1.0], [-1.0, 1.0]])
        # Vecteur force élémentaire (charge évaluée au centre de l'élément)
        x_mid = 0.5 * (nodes[e] + nodes[e+1])
        qe = q_func(x_mid)
        fe = qe * h[e] / 2.0 * np.array([1.0, 1.0])
        # Assemblage : ajout dans les ddl (e, e+1)
        K[e:e+2, e:e+2] += ke
        f[e:e+2]        += fe

    # 4. CL Neumann : force à droite
    f[-1] += F_tip

    # 5. CL Dirichlet u(0)=0 : on supprime la 1re ligne/colonne
    u = np.zeros(N)
    u[1:] = np.linalg.solve(K[1:, 1:], f[1:])

    return nodes, u
```

</details>


## 7. Exemple : charge répartie constante

Barre $L=1$, $EA=1$, charge $q(x) = q_0 = 1$ (constante), pas de force à l'extrémité.

**Solution analytique** : on intègre deux fois $-EA u'' = q_0$ avec $u(0)=0$ et $u'(L)=0$ :

$$u_{\text{exact}}(x) = \frac{q_0\, x\,(2L - x)}{2\,EA}$$

Au bout : $u(L) = q_0 L^2 / (2 EA) = 0.5$.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
L, EA, q0 = 1.0, 1.0, 1.0
u_exact = lambda x: q0 * x * (2*L - x) / (2*EA)

fig, axes = plt.subplots(1, 2, figsize=(12, 4))

# Plusieurs maillages
for n in [2, 4, 8]:
    nodes, u = solve_bar(L, EA, n, q_func=lambda x: q0)
    axes[0].plot(nodes, u, 'o-', label=f'FEM, n={n}', alpha=0.8)

# Solution analytique
x_fine = np.linspace(0, L, 200)
axes[0].plot(x_fine, u_exact(x_fine), 'k--', label='analytique', lw=1.5)
axes[0].set_xlabel('x'); axes[0].set_ylabel('u(x)')
axes[0].set_title('Déplacement de la barre — charge répartie constante')
axes[0].legend(); axes[0].grid(alpha=0.3)

# Erreur ponctuelle pour n=8
n = 8
nodes, u = solve_bar(L, EA, n, q_func=lambda x: q0)
axes[1].plot(nodes, u - u_exact(nodes), 'o-')
axes[1].set_xlabel('x'); axes[1].set_ylabel(r'$u_h - u_{exact}$')
axes[1].set_title(f'Erreur aux nœuds (n={n})')
axes[1].axhline(0, color='k', lw=0.5); axes[1].grid(alpha=0.3)
plt.tight_layout(); plt.show()
```

</details>


{{< lab "barre" >}}


**Observation surprenante** : pour cette équation, l'erreur **aux nœuds est nulle** (à la précision machine près). C'est une propriété spéciale du 1D avec EF P1 — entre les nœuds, par contre, la solution FEM (linéaire) diffère de la solution exacte (parabolique).

## 8. Étude de convergence

Théorie : pour des éléments linéaires (P1), l'erreur en norme $L^2$ se comporte comme $\mathcal{O}(h^2)$. Vérifions.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def L2_error(L, EA, n, q_func, u_exact_func, n_quad=50):
    """Erreur L2 globale (intégrée par quadrature de Simpson sur chaque élément)."""
    nodes, u = solve_bar(L, EA, n, q_func=q_func)
    err2 = 0.0
    for e in range(n):
        x_e = np.linspace(nodes[e], nodes[e+1], n_quad)
        # u_h linéaire entre u[e] et u[e+1]
        t = (x_e - nodes[e]) / (nodes[e+1] - nodes[e])
        u_h = (1-t) * u[e] + t * u[e+1]
        u_ex = u_exact_func(x_e)
        # Simpson approximé par trapèze haute résolution
        err2 += np.trapezoid((u_h - u_ex)**2, x_e)
    return np.sqrt(err2)

ns = [2, 4, 8, 16, 32, 64, 128]
errs = [L2_error(L, EA, n, lambda x: q0, u_exact) for n in ns]
hs = [L/n for n in ns]

fig, ax = plt.subplots(figsize=(6.5, 4.5))
ax.loglog(hs, errs, 'o-', label=r'erreur $\|u_h - u_{exact}\|_{L^2}$')
# Pente théorique h^2
ref = errs[0] * (np.array(hs) / hs[0])**2
ax.loglog(hs, ref, 'k--', label=r'pente $h^2$ (théorique)')
ax.set_xlabel('h (taille d\'élément)'); ax.set_ylabel('erreur L2')
ax.set_title('Convergence en maillage : EF P1 → ordre 2')
ax.legend(); ax.grid(alpha=0.3, which='both')
plt.show()

# Pente effective
for i in range(1, len(ns)):
    p = np.log(errs[i]/errs[i-1]) / np.log(hs[i]/hs[i-1])
    print(f'n={ns[i-1]:3d} → n={ns[i]:3d}  : ordre observé ≈ {p:.3f}')
```

</details>


{{< lab "convergence1d" >}}


On retrouve bien la pente théorique de **2** : diviser $h$ par 2 divise l'erreur par 4. C'est le résultat classique pour des éléments linéaires.

## 9. Variante : force ponctuelle à l'extrémité

Sans charge répartie, juste une traction $F$ à droite. Solution exacte : $u(x) = F x / (EA)$ (linéaire). EF P1 doit retrouver l'**exact** dès n=1, puisque la solution est dans l'espace d'approximation.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
L, EA, F = 1.0, 1.0, 1.0
for n in [1, 4]:
    nodes, u = solve_bar(L, EA, n, q_func=lambda x: 0.0, F_tip=F)
    err_max = np.max(np.abs(u - F*nodes/EA))
    print(f'n={n} : u(L)={u[-1]:.6f} (exact = {F*L/EA}), erreur max aux nœuds = {err_max:.2e}')
```

</details>


<pre class="nb-out">n=1 : u(L)=1.000000 (exact = 1.0), erreur max aux nœuds = 0.00e+00
n=4 : u(L)=1.000000 (exact = 1.0), erreur max aux nœuds = 4.44e-16</pre>


## 10. Bonus : équation de la chaleur 1D — même code !

Le **gros intérêt** de la formulation EF, c'est qu'elle est ultra-générique. Pour la conduction thermique stationnaire :

$$-\frac{d}{dx}\!\left(\kappa \frac{dT}{dx}\right) = s(x)$$

C'est **structurellement la même équation** que la barre, avec $u \leftrightarrow T$, $EA \leftrightarrow \kappa$ (conductivité), $q \leftrightarrow s$ (terme source thermique), $F \leftrightarrow \Phi$ (flux imposé).

**On utilise donc la même fonction `solve_bar`** sans rien changer.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Mur de longueur L, conductivité kappa, T(0) imposée à 0,
# flux entrant Phi en x=L, source surfacique s(x) = s0 * sin(pi x / L)
L, kappa, Phi, s0 = 1.0, 2.0, 0.0, 50.0
source = lambda x: s0 * np.sin(np.pi * x / L)

# Solution analytique pour ce cas (en intégrant deux fois) :
# T(x) = (s0 L^2 / (kappa pi^2)) * sin(pi x / L) + (s0 L / (kappa pi) + Phi/kappa) * x
# (le terme en x vient de la condition de flux en x = L : kappa T'(L) = Phi)
T_exact = lambda x: s0 * L**2 / (kappa * np.pi**2) * np.sin(np.pi*x/L) + (s0 * L / (kappa * np.pi) + Phi/kappa) * x

nodes, T = solve_bar(L, kappa, n_elements=20, q_func=source, F_tip=Phi)
x_fine = np.linspace(0, L, 200)

fig, ax = plt.subplots(figsize=(8, 4))
ax.plot(nodes, T, 'o-', label='FEM (n=20)')
ax.plot(x_fine, T_exact(x_fine), 'k--', lw=1.2, label='analytique')
ax.set_xlabel('x'); ax.set_ylabel('Température T(x)')
ax.set_title('Conduction thermique 1D — résolue par la même fonction !')
ax.legend(); ax.grid(alpha=0.3); plt.show()
```

</details>


{{< fig "notebooks/elements-finis-1d/fig-17-1.png" >}}


## Pour aller plus loin

Cet exemple 1D contient **toute** la mécanique des EF. Les extensions :

- **2D / 3D** : on remplace la fonction chapeau par des fonctions de forme sur triangles (T3, T6) ou quadrangles (Q4, Q9). La matrice élémentaire devient un peu plus compliquée à intégrer (quadrature de Gauss au lieu de calcul à la main), mais le squelette assemblage + CL est strictement le même. Voir le notebook SIMP pour un exemple de Q4 en 2D.
- **Éléments d'ordre supérieur (P2, P3...)** : on enrichit l'espace avec des fonctions quadratiques → convergence en $h^3, h^4$ au lieu de $h^2$, mais plus de ddl par élément.
- **Problèmes vectoriels** (élasticité 2D/3D) : 2 ou 3 ddl par nœud (déplacements $u_x, u_y, u_z$), matrices élémentaires plus grandes (8×8 en Q4).
- **Problèmes instationnaires** : on ajoute une matrice de masse $\mathbf{M}$ et on intègre en temps (Euler, Newmark...).
- **Multi-physique** : couplage thermo-mécanique, fluide-structure, etc. — on assemble plusieurs blocs $\mathbf{K}$.
- **Non-linéaire** : géométrique (grands déplacements), matériau (plasticité), contact... → boucle Newton autour de l'assemblage.

**Bibliothèques Python sérieuses** : FEniCS / FEniCSx, Firedrake, scikit-fem, SfePy. Toutes reposent sur le même squelette que ce notebook, mais avec maillages non structurés, intégration de Gauss, parallélisme MPI, solveurs creux performants.

**Références pédagogiques** :
- T.J.R. Hughes, *The Finite Element Method*, Dover, 2000 (la bible).
- O. Zienkiewicz, R. Taylor, *The Finite Element Method*, vol. 1-3.
- C. Johnson, *Numerical Solution of Partial Differential Equations by the Finite Element Method*, Dover (compact et clair).
