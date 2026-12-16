---
title: "Visualisation de résultats éléments finis : du nœud à l'image (C3D8)"
description: "Notebook interactif MICADO : poutre cantilever en hexaèdres C3D8, déplacements et contraintes aux nœuds, moyennation nodale, export VTU et CalculiX."
vue: "nb"
url: "/prototypes/visualisation-c3d8/"
notebook: "notebooks/visualisation-c3d8.ipynb"
labs_js: ["poutre"]
dependances: ""
---

---

**Objectifs :**
- Comprendre comment les résultats EF sont stockés aux nœuds (déplacements vs. contraintes)
- Maîtriser les fonctions de forme de l'élément C3D8 (hexaèdre trilinéaire 8 nœuds)
- Savoir interpoler les champs à l'intérieur d'un élément pour la visualisation
- Comprendre la problématique de la **moyennation nodale** des contraintes
- Produire des visualisations avec matplotlib uniquement (aucune dépendance VTK)

**Dépendances :** `numpy`, `matplotlib` uniquement.

**Prérequis :** Notions de méthode des éléments finis, mécanique des milieux continus.

---
## 1. Problème modèle : poutre cantilever

On étudie une poutre encastrée-libre soumise à une charge $P$ à son extrémité.

```
     Encastrement                          Charge P (↓ Z)
     ┃▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓┃
     ┃▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓┃ ↓ P
     ┃▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓┃
     x=0              → X                          x=L
```

L'axe X est l'axe de la poutre. La section est dans le plan YZ, centrée sur l'axe neutre.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
import numpy as np
import matplotlib.pyplot as plt
from matplotlib.tri import Triangulation
import matplotlib.colors as mcolors

# --- Paramètres du problème ---
L  = 1.0       # longueur [m]
b  = 0.1       # largeur section (Y) [m]
h  = 0.1       # hauteur section (Z) [m]
E  = 210e9     # module de Young [Pa]
nu = 0.3       # coefficient de Poisson
P  = 1000.0    # charge ponctuelle [N]

I_section = b * h**3 / 12
w_max = P * L**3 / (3 * E * I_section)

print(f"Moment d'inertie : I = {I_section:.4e} m⁴")
print(f"Flèche analytique max : {w_max*1e3:.4f} mm")
```

</details>


<pre class="nb-out">Moment d&#x27;inertie : I = 8.3333e-06 m⁴
Flèche analytique max : 0.1905 mm</pre>


---
## 2. L'élément C3D8 — hexaèdre trilinéaire à 8 nœuds

### 2.1 Géométrie et numérotation

L'élément C3D8 est un hexaèdre (brique) à **8 nœuds** situés aux sommets. C'est l'élément volumique le plus simple et le plus utilisé, notamment quand la base géométrique est un voxel.

```
        Élément de référence (ξ, η, ζ) ∈ [-1, 1]³

              7 ─────────────── 6          ζ
             /|                /|          ↑
            / |               / |          |   η
           /  |              /  |          |  ╱
          /   |             /   |          | ╱
         4 ─────────────── 5    |          └──────→ ξ
         |    |             |   |
         |    3 ──────────- |── 2
         |   /              |  /
         |  /               | /
         | /                |/
         0 ─────────────── 1
```

Chaque nœud porte **3 degrés de liberté** de translation $(u_x, u_y, u_z)$, soit **24 DDL** par élément.

| Nœud | ξ  | η  | ζ  | Position |
|------|----|----|----|---------|
| 0    | -1 | -1 | -1 | Coin inf. avant gauche |
| 1    | +1 | -1 | -1 | Coin inf. avant droit |
| 2    | +1 | +1 | -1 | Coin inf. arrière droit |
| 3    | -1 | +1 | -1 | Coin inf. arrière gauche |
| 4    | -1 | -1 | +1 | Coin sup. avant gauche |
| 5    | +1 | -1 | +1 | Coin sup. avant droit |
| 6    | +1 | +1 | +1 | Coin sup. arrière droit |
| 7    | -1 | +1 | +1 | Coin sup. arrière gauche |

### 2.2 Fonctions de forme

Les fonctions de forme du C3D8 sont **trilinéaires** — le produit de trois fonctions linéaires en $\xi$, $\eta$, $\zeta$ :

$$N_i(\xi, \eta, \zeta) = \frac{1}{8}(1 + \xi_i\xi)(1 + \eta_i\eta)(1 + \zeta_i\zeta)$$

où $(\xi_i, \eta_i, \zeta_i)$ sont les coordonnées du nœud $i$ dans l'espace de référence.

Toute grandeur est interpolée dans l'élément par :

$$\mathbf{u}(\xi, \eta, \zeta) = \sum_{i=0}^{7} N_i(\xi, \eta, \zeta) \, \mathbf{u}_i$$

**Propriétés fondamentales :**
- Partition de l'unité : $\sum_{i=0}^{7} N_i = 1$ en tout point
- Kronecker : $N_i(\xi_j, \eta_j, \zeta_j) = \delta_{ij}$ (vaut 1 au nœud $i$, 0 aux autres)

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def shape_functions_c3d8(xi, eta, zeta):
    """
    Fonctions de forme de l'hexaèdre trilinéaire à 8 nœuds.

    Paramètres :
        xi, eta, zeta : coordonnées dans l'espace de référence [-1, 1]³

    Retourne :
        N : array (8,) — valeurs des 8 fonctions de forme
    """
    # Coordonnées des 8 nœuds dans l'espace de référence
    nodes_ref = np.array([
        [-1, -1, -1],  # 0
        [+1, -1, -1],  # 1
        [+1, +1, -1],  # 2
        [-1, +1, -1],  # 3
        [-1, -1, +1],  # 4
        [+1, -1, +1],  # 5
        [+1, +1, +1],  # 6
        [-1, +1, +1],  # 7
    ], dtype=float)

    N = np.zeros(8)
    for i in range(8):
        xi_i, eta_i, zeta_i = nodes_ref[i]
        N[i] = 0.125 * (1 + xi_i*xi) * (1 + eta_i*eta) * (1 + zeta_i*zeta)

    return N


# Vérification
test_points = [(0,0,0), (0.3,-0.7,0.5), (-1,-1,-1), (1,1,1)]
for pt in test_points:
    N = shape_functions_c3d8(*pt)
    print(f"  Point {str(pt):22s} → sum(N) = {N.sum():.12f}")

# Test Kronecker : au nœud 0 (-1,-1,-1), seul N[0] vaut 1
N0 = shape_functions_c3d8(-1, -1, -1)
print(f"\n  Au nœud 0 : N = {N0}")
print(f"  → N[0] = {N0[0]:.1f}, tous les autres = 0 ✓")
```

</details>


<pre class="nb-out">  Point (0, 0, 0)              → sum(N) = 1.000000000000
  Point (0.3, -0.7, 0.5)       → sum(N) = 1.000000000000
  Point (-1, -1, -1)           → sum(N) = 1.000000000000
  Point (1, 1, 1)              → sum(N) = 1.000000000000

  Au nœud 0 : N = [1. 0. 0. 0. 0. 0. 0. 0.]
  → N[0] = 1.0, tous les autres = 0 ✓</pre>


---
## 3. Nature des données nodales : déplacements vs. contraintes

C'est un point fondamental : les **déplacements** et les **contraintes** aux nœuds n'ont pas la même nature ni la même origine.

### 3.1 Déplacements aux nœuds — valeurs directes

Les déplacements nodaux $\mathbf{u}_i = (u_x, u_y, u_z)_i$ sont les **inconnues principales** (degrés de liberté) du problème EF. Ce sont les valeurs que le solveur calcule en résolvant le système $\mathbf{K} \mathbf{u} = \mathbf{f}$.

Le champ de déplacement en tout point de l'élément est obtenu par **interpolation directe** :

$$\mathbf{u}(\xi, \eta, \zeta) = \sum_{i=0}^{7} N_i(\xi, \eta, \zeta) \, \mathbf{u}_i$$

**Propriété clé :** Un nœud partagé entre plusieurs éléments a une **valeur unique** de déplacement — continuité C⁰ garantie. Pas de moyennation nécessaire.

### 3.2 Contraintes aux nœuds — valeurs moyennées

Les contraintes ne sont **pas** des inconnues du problème. Elles sont dérivées des déplacements :

$$\mathbf{u} \xrightarrow{\text{dérivation}} \boldsymbol{\varepsilon} = \frac{1}{2}(\nabla\mathbf{u} + \nabla\mathbf{u}^T) \xrightarrow{\text{Hooke}} \boldsymbol{\sigma} = \mathbf{C} : \boldsymbol{\varepsilon}$$

Le solveur calcule les contraintes aux **points de Gauss** (points d'intégration, typiquement $2 \times 2 \times 2 = 8$ points pour un C3D8). Pour obtenir des valeurs aux nœuds :

#### Étape 1 : Extrapolation Gauss → nœuds (par élément)

Chaque élément extrapole ses contraintes depuis ses 8 points de Gauss vers ses 8 nœuds.

#### Étape 2 : Moyennation nodale

Un nœud partagé par $k$ éléments reçoit $k$ valeurs différentes. La valeur finale est la moyenne :

$$\sigma_\text{nœud} = \frac{1}{k} \sum_{e=1}^{k} \sigma^{(e)}_\text{nœud}$$

**La discontinuité entre éléments est un indicateur de qualité du maillage.**

### 3.3 Pour la visualisation

Quand un visualisateur reçoit des valeurs nodales (déplacements ou contraintes déjà moyennées), le processus est le même :

1. Sous-découper chaque élément en petits triangles
2. Interpoler avec les fonctions de forme $N_i$
3. Colorier selon la valeur interpolée

| Grandeur | Au nœud | Interpolation | Moyennation |
|----------|---------|---------------|-------------|
| Déplacement $\mathbf{u}$ | Valeur exacte (unique) | $\mathbf{u} = \sum N_i \mathbf{u}_i$ | Non nécessaire |
| Contrainte $\boldsymbol{\sigma}$ | Extrapolée puis moyennée | $\boldsymbol{\sigma} = \sum N_i \boldsymbol{\sigma}_i$ | Oui (entre éléments) |

---
## 4. Construction du maillage

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def generer_maillage_c3d8(Lx, Ly, Lz, nx, ny, nz):
    """
    Génère un maillage hexaédrique linéaire (C3D8) d'un parallélépipède.

    Grille régulière (nx+1) × (ny+1) × (nz+1) nœuds.

    Retourne :
        nodes    : array (N, 3)
        elements : array (M, 8) — connectivité 0-indexée
    """
    x = np.linspace(0, Lx, nx + 1)
    y = np.linspace(-Ly/2, Ly/2, ny + 1)
    z = np.linspace(-Lz/2, Lz/2, nz + 1)

    xx, yy, zz = np.meshgrid(x, y, z, indexing='ij')
    nodes = np.column_stack([xx.ravel(), yy.ravel(), zz.ravel()])

    def nid(i, j, k):
        return i * (ny+1) * (nz+1) + j * (nz+1) + k

    elements = []
    for ex in range(nx):
        for ey in range(ny):
            for ez in range(nz):
                # 8 sommets — convention VTK_HEXAHEDRON (type 12)
                elem = [
                    nid(ex,   ey,   ez),    # 0
                    nid(ex+1, ey,   ez),    # 1
                    nid(ex+1, ey+1, ez),    # 2
                    nid(ex,   ey+1, ez),    # 3
                    nid(ex,   ey,   ez+1),  # 4
                    nid(ex+1, ey,   ez+1),  # 5
                    nid(ex+1, ey+1, ez+1),  # 6
                    nid(ex,   ey+1, ez+1),  # 7
                ]
                elements.append(elem)

    return nodes, np.array(elements)


# Maillage de la poutre : 10 × 4 × 4 éléments C3D8
nx, ny, nz = 10, 4, 4
nodes, elements = generer_maillage_c3d8(L, b, h, nx, ny, nz)

print(f"Maillage : {len(elements)} éléments C3D8 ({nx}×{ny}×{nz})")
print(f"           {len(nodes)} nœuds, {len(nodes)*3} DDL")
print(f"           X ∈ [{nodes[:,0].min():.2f}, {nodes[:,0].max():.2f}]")
print(f"           Y ∈ [{nodes[:,1].min():.3f}, {nodes[:,1].max():.3f}]")
print(f"           Z ∈ [{nodes[:,2].min():.3f}, {nodes[:,2].max():.3f}]")
```

</details>


<pre class="nb-out">Maillage : 160 éléments C3D8 (10×4×4)
           275 nœuds, 825 DDL
           X ∈ [0.00, 1.00]
           Y ∈ [-0.050, 0.050]
           Z ∈ [-0.050, 0.050]</pre>


---
## 5. Champs analytiques aux nœuds

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def solution_analytique(coords, L, b, h, E, nu, P):
    """Solution analytique Euler-Bernoulli pour la poutre cantilever."""
    x, y, z = coords[:,0], coords[:,1], coords[:,2]
    I = b * h**3 / 12

    uz = -P / (6*E*I) * (3*L*x**2 - x**3)
    dwdx = -P / (6*E*I) * (6*L*x - 3*x**2)
    ux = -z * dwdx
    uy = nu * P * y * (L - x) / (E * b * h)
    disp = np.column_stack([ux, uy, uz])

    sigma_xx = P * (L - x) * z / I
    tau_xz = P / (2*I) * (h**2/4 - z**2)
    zeros = np.zeros_like(x)
    stress = np.column_stack([sigma_xx, zeros, zeros, zeros, zeros, tau_xz])

    return disp, stress


def von_mises(stress):
    """σ_VM depuis le tenseur 6 composantes (Voigt)."""
    s = stress
    return np.sqrt(0.5 * (
        (s[:,0]-s[:,1])**2 + (s[:,1]-s[:,2])**2 + (s[:,2]-s[:,0])**2
        + 6*(s[:,3]**2 + s[:,4]**2 + s[:,5]**2)
    ))


disp_nodal, stress_nodal = solution_analytique(nodes, L, b, h, E, nu, P)
vm_nodal = von_mises(stress_nodal)

print(f"Résultats aux nœuds :")
print(f"  uz max = {disp_nodal[:,2].min()*1e3:.4f} mm  (théorique : {-w_max*1e3:.4f} mm)")
print(f"  σ_xx max = {stress_nodal[:,0].max()/1e6:.2f} MPa")
print(f"  σ_VM max = {vm_nodal.max()/1e6:.2f} MPa")
```

</details>


<pre class="nb-out">Résultats aux nœuds :
  uz max = -0.1905 mm  (théorique : -0.1905 mm)
  σ_xx max = 6.00 MPa
  σ_VM max = 6.00 MPa</pre>


---
## 6. Visualisation avec matplotlib

### 6.1 Interpolation sur une face de l'élément C3D8

Pour afficher un champ, on sous-échantillonne chaque face de chaque élément en évaluant les fonctions de forme sur une grille fine.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Les 6 faces d'un hexaèdre C3D8 (4 nœuds par face)
# Chaque face est définie par une coordonnée de référence fixe.
FACES_C3D8 = {
    'z_min': {'fixed': ('zeta', -1), 'corners': [0,1,2,3]},
    'z_max': {'fixed': ('zeta', +1), 'corners': [4,5,6,7]},
    'y_min': {'fixed': ('eta',  -1), 'corners': [0,1,5,4]},
    'y_max': {'fixed': ('eta',  +1), 'corners': [3,2,6,7]},
    'x_min': {'fixed': ('xi',   -1), 'corners': [0,3,7,4]},
    'x_max': {'fixed': ('xi',   +1), 'corners': [1,2,6,5]},
}


def interpoler_sur_face_c3d8(face_info, elem_nodes, elem_values, n_sub=5):
    """
    Interpole un champ sur une face d'un élément C3D8
    en utilisant les fonctions de forme trilinéaires.
    """
    fixed_axis, fixed_val = face_info['fixed']

    t = np.linspace(-1, 1, n_sub)
    t1, t2 = np.meshgrid(t, t)
    t1, t2 = t1.ravel(), t2.ravel()

    if fixed_axis == 'xi':
        xi_p, eta_p, zeta_p = np.full_like(t1, fixed_val), t1, t2
    elif fixed_axis == 'eta':
        xi_p, eta_p, zeta_p = t1, np.full_like(t1, fixed_val), t2
    else:
        xi_p, eta_p, zeta_p = t1, t2, np.full_like(t1, fixed_val)

    n_pts = len(t1)
    is_scalar = (elem_values.ndim == 1)
    pts = np.zeros((n_pts, 3))
    vals = np.zeros(n_pts) if is_scalar else np.zeros((n_pts, elem_values.shape[1]))

    for p in range(n_pts):
        N = shape_functions_c3d8(xi_p[p], eta_p[p], zeta_p[p])
        pts[p] = N @ elem_nodes
        vals[p] = N @ elem_values

    # Triangulation de la grille n_sub × n_sub
    tris = []
    for i in range(n_sub - 1):
        for j in range(n_sub - 1):
            idx = i * n_sub + j
            tris.append([idx, idx+1, idx+n_sub])
            tris.append([idx+1, idx+n_sub+1, idx+n_sub])

    return pts, vals, np.array(tris)


print("Fonctions d'interpolation C3D8 définies.")
```

</details>


<pre class="nb-out">Fonctions d&#x27;interpolation C3D8 définies.</pre>


<details class="nb-code"><summary>Voir le code Python</summary>

```python
def extraire_surface_externe(nodes, elements, Lx, Ly, Lz, tol=1e-8):
    """Identifie les faces externes du maillage."""
    faces_list = []
    for ei, elem in enumerate(elements):
        ec = nodes[elem]
        for fn, fi in FACES_C3D8.items():
            fc = ec[fi['corners']]
            if fn == 'x_min' and np.all(np.abs(fc[:,0]) < tol):
                faces_list.append((ei, fn))
            elif fn == 'x_max' and np.all(np.abs(fc[:,0] - Lx) < tol):
                faces_list.append((ei, fn))
            elif fn == 'y_min' and np.all(np.abs(fc[:,1] + Ly/2) < tol):
                faces_list.append((ei, fn))
            elif fn == 'y_max' and np.all(np.abs(fc[:,1] - Ly/2) < tol):
                faces_list.append((ei, fn))
            elif fn == 'z_min' and np.all(np.abs(fc[:,2] + Lz/2) < tol):
                faces_list.append((ei, fn))
            elif fn == 'z_max' and np.all(np.abs(fc[:,2] - Lz/2) < tol):
                faces_list.append((ei, fn))
    return faces_list


faces_ext = extraire_surface_externe(nodes, elements, L, b, h)
print(f"Faces externes : {len(faces_ext)}")
from collections import Counter
for name, count in sorted(Counter(f[1] for f in faces_ext).items()):
    print(f"  {name:8s} : {count}")
```

</details>


<pre class="nb-out">Faces externes : 192
  x_max    : 16
  x_min    : 16
  y_max    : 40
  y_min    : 40
  z_max    : 40
  z_min    : 40</pre>


### 6.2 Coupe dans le plan XZ

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def plot_coupe_xz(nodes, elements, field, field_name, n_sub=6,
                  cmap='coolwarm', unite='', figsize=(14, 4)):
    """Trace un champ scalaire dans le plan XZ (coupe à η=0)."""
    fig, ax = plt.subplots(1, 1, figsize=figsize)
    vmin, vmax = field.min(), field.max()
    if vmin < 0 and vmax > 0:
        vabs = max(abs(vmin), abs(vmax))
        vmin, vmax = -vabs, vabs

    for ei, elem in enumerate(elements):
        ec = nodes[elem]
        ef = field[elem]
        face_info = {'fixed': ('eta', 0)}  # coupe milieu section
        pts, vals, tris = interpoler_sur_face_c3d8(face_info, ec, ef, n_sub=n_sub)
        triang = Triangulation(pts[:, 0], pts[:, 2], tris)
        ax.tripcolor(triang, vals, cmap=cmap, vmin=vmin, vmax=vmax,
                     shading='gouraud', edgecolors='none')

    # Contour des éléments
    for ei, elem in enumerate(elements):
        c = nodes[elem[:8]]
        face = c[[0,1,5,4,0]]
        ax.plot(face[:,0], face[:,2], 'k-', linewidth=0.3, alpha=0.3)

    sm = plt.cm.ScalarMappable(cmap=cmap, norm=plt.Normalize(vmin, vmax))
    cb = plt.colorbar(sm, ax=ax)
    cb.set_label(f'{field_name} {unite}', fontsize=11)
    ax.set_xlabel('X [m]', fontsize=11)
    ax.set_ylabel('Z [m]', fontsize=11)
    ax.set_title(f'{field_name} — coupe XZ (y=0)', fontsize=13)
    ax.set_aspect('equal')
    plt.tight_layout()
    return fig


fig1 = plot_coupe_xz(nodes, elements, disp_nodal[:,2]*1e3,
                      'Déplacement uz', cmap='coolwarm', unite='[mm]')
fig1.savefig('coupe_uz.png', dpi=150, bbox_inches='tight')
plt.show()
```

</details>


{{< fig "notebooks/visualisation-c3d8/fig-15-1.png" >}}


<details class="nb-code"><summary>Voir le code Python</summary>

```python
fig2 = plot_coupe_xz(nodes, elements, stress_nodal[:,0]/1e6,
                      'Contrainte σ_xx', cmap='coolwarm', unite='[MPa]')
fig2.savefig('coupe_sigma_xx.png', dpi=150, bbox_inches='tight')
plt.show()
print("→ σ_xx : traction (rouge) en haut, compression (bleu) en bas,")
print("  maximal à l'encastrement, nul à l'extrémité libre.")
```

</details>


{{< fig "notebooks/visualisation-c3d8/fig-16-2.png" >}}


<pre class="nb-out">→ σ_xx : traction (rouge) en haut, compression (bleu) en bas,
  maximal à l&#x27;encastrement, nul à l&#x27;extrémité libre.</pre>


<details class="nb-code"><summary>Voir le code Python</summary>

```python
fig3 = plot_coupe_xz(nodes, elements, vm_nodal/1e6,
                      'Contrainte de Von Mises', cmap='hot_r', unite='[MPa]')
fig3.savefig('coupe_vonmises.png', dpi=150, bbox_inches='tight')
plt.show()
```

</details>


{{< fig "notebooks/visualisation-c3d8/fig-17-3.png" >}}


{{< lab "poutre" >}}


### 6.3 Visualisation 3D de la surface

<details class="nb-code"><summary>Voir le code Python</summary>

```python
from mpl_toolkits.mplot3d.art3d import Poly3DCollection

def plot_surface_3d(nodes, elements, faces_ext, field, field_name,
                    n_sub=4, cmap='coolwarm', unite='', scale_disp=None,
                    disp_field=None, figsize=(14, 7)):
    """Tracé 3D de la surface avec Poly3DCollection."""
    fig = plt.figure(figsize=figsize)
    ax = fig.add_subplot(111, projection='3d')

    vmin, vmax = field.min(), field.max()
    if vmin < 0 and vmax > 0:
        vabs = max(abs(vmin), abs(vmax))
        vmin, vmax = -vabs, vabs
    norm = mcolors.Normalize(vmin=vmin, vmax=vmax)
    cmap_obj = plt.colormaps.get_cmap(cmap)

    all_verts = []
    all_colors = []

    for ei, face_name in faces_ext:
        elem = elements[ei]
        elem_coords = nodes[elem].copy()
        if scale_disp is not None and disp_field is not None:
            elem_coords = elem_coords + scale_disp * disp_field[elem]
        elem_field = field[elem]
        face_info = FACES_C3D8[face_name]

        pts, vals, tris = interpoler_sur_face_c3d8(
            face_info, elem_coords, elem_field, n_sub=n_sub)
        for tri in tris:
            all_verts.append(pts[tri])
            all_colors.append(cmap_obj(norm(vals[tri].mean())))

    poly = Poly3DCollection(all_verts, facecolors=all_colors,
                            edgecolors='none', alpha=0.9)
    ax.add_collection3d(poly)

    all_pts = np.concatenate(all_verts, axis=0)
    for dim, lb in enumerate(['x','y','z']):
        lo, hi = all_pts[:,dim].min(), all_pts[:,dim].max()
        sp = hi - lo if hi > lo else 0.01
        getattr(ax, f'set_{lb}lim')(lo - 0.05*sp, hi + 0.05*sp)

    sm = plt.cm.ScalarMappable(cmap=cmap, norm=norm)
    plt.colorbar(sm, ax=ax, shrink=0.6, pad=0.1, label=f'{field_name} {unite}')
    title = f'{field_name}' + (f' (déformée ×{scale_disp})' if scale_disp else '')
    ax.set_title(title, fontsize=13)
    ax.set_xlabel('X'); ax.set_ylabel('Y'); ax.set_zlabel('Z')
    ax.view_init(elev=25, azim=-60)
    plt.tight_layout()
    return fig


fig4 = plot_surface_3d(nodes, elements, faces_ext,
    field=stress_nodal[:,0]/1e6, field_name='σ_xx', unite='[MPa]',
    cmap='coolwarm', scale_disp=200, disp_field=disp_nodal, n_sub=4)
fig4.savefig('surface_3d_sigma_xx.png', dpi=150, bbox_inches='tight')
plt.show()
```

</details>


{{< fig "notebooks/visualisation-c3d8/fig-19-4.png" >}}


---
## 7. Démonstration : l'effet de la moyennation nodale

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def illustrer_moyennation(nodes, elements, stress_nodal):
    """Simule et analyse la moyennation nodale des contraintes."""
    n_nodes = len(nodes)
    sigma_xx = stress_nodal[:, 0]
    np.random.seed(42)

    sigma_somme = np.zeros(n_nodes)
    sigma_count = np.zeros(n_nodes)
    contributions = {i: [] for i in range(n_nodes)}

    for ei, elem in enumerate(elements):
        bruit = 1.0 + 0.05 * np.random.randn(8)
        sigma_elem = sigma_xx[elem] * bruit
        for li, gi in enumerate(elem):
            sigma_somme[gi] += sigma_elem[li]
            sigma_count[gi] += 1
            contributions[gi].append(sigma_elem[li])

    ecarts = []
    for i in range(n_nodes):
        if len(contributions[i]) > 1 and abs(sigma_xx[i]) > 1:
            c = np.array(contributions[i])
            ecarts.append((c.max()-c.min()) / abs(sigma_somme[i]/sigma_count[i]))
    ecarts = np.array(ecarts)

    print(f"Nombre moyen d'éléments par nœud : {sigma_count.mean():.1f}")
    print(f"  (min={int(sigma_count.min())}, max={int(sigma_count.max())})")
    print(f"Écart relatif moyen  : {ecarts.mean()*100:.1f}%")
    print(f"Écart relatif max    : {ecarts.max()*100:.1f}%")
    print(f"→ Écart > 10-15% = maillage insuffisant")
    return sigma_count

node_count = illustrer_moyennation(nodes, elements, stress_nodal)
```

</details>


<pre class="nb-out">Nombre moyen d&#x27;éléments par nœud : 4.7
  (min=1, max=8)
Écart relatif moyen  : 10.0%
Écart relatif max    : 26.1%
→ Écart &gt; 10-15% = maillage insuffisant</pre>


<details class="nb-code"><summary>Voir le code Python</summary>

```python
fig5 = plot_coupe_xz(nodes, elements, node_count,
                      'Nombre d\'éléments par nœud', cmap='YlOrRd', unite='')
fig5.savefig('coupe_nb_elements.png', dpi=150, bbox_inches='tight')
plt.show()
print("→ Nœuds internes : jusqu'à 8 éléments ; nœuds de coin : 1 seul.")
```

</details>


{{< fig "notebooks/visualisation-c3d8/fig-22-5.png" >}}


<pre class="nb-out">→ Nœuds internes : jusqu&#x27;à 8 éléments ; nœuds de coin : 1 seul.</pre>


---
## 8. Profils le long de la poutre

<details class="nb-code"><summary>Voir le code Python</summary>

```python
tol = 1e-6

# Nœuds sur l'axe neutre
mask_axe = (np.abs(nodes[:,1]) < tol) & (np.abs(nodes[:,2]) < tol)
idx_axe = np.where(mask_axe)[0]
x_axe = nodes[idx_axe, 0]
ordre = np.argsort(x_axe)

# Nœuds fibre inférieure
mask_fib = (np.abs(nodes[:,1]) < tol) & (np.abs(nodes[:,2] + h/2) < tol)
idx_fib = np.where(mask_fib)[0]
x_fib = nodes[idx_fib, 0]
ordre_fib = np.argsort(x_fib)

# Analytique fin
x_ana = np.linspace(0, L, 200)
uz_ana = -P / (6*E*I_section) * (3*L*x_ana**2 - x_ana**3)
sxx_ana = P * (L - x_ana) * (-h/2) / I_section

fig, axes = plt.subplots(1, 3, figsize=(17, 5))

axes[0].plot(x_ana*1e2, uz_ana*1e3, 'b-', lw=2, label='Analytique')
axes[0].plot(x_axe[ordre]*1e2, disp_nodal[idx_axe[ordre],2]*1e3, 'ro', ms=5, label='Nœuds EF')
axes[0].set_xlabel('X [cm]'); axes[0].set_ylabel('uz [mm]')
axes[0].set_title('Flèche (axe neutre)'); axes[0].legend(); axes[0].grid(alpha=0.3)

axes[1].plot(x_ana*1e2, sxx_ana/1e6, 'b-', lw=2, label='Analytique')
axes[1].plot(x_fib[ordre_fib]*1e2, stress_nodal[idx_fib[ordre_fib],0]/1e6, 'rs', ms=5, label='Nœuds EF')
axes[1].set_xlabel('X [cm]'); axes[1].set_ylabel('σ_xx [MPa]')
axes[1].set_title('σ_xx fibre z=-h/2'); axes[1].legend(); axes[1].grid(alpha=0.3)

# Section à x=L/2
mask_sec = (np.abs(nodes[:,0]-L/2) < L/(2*nx)+tol) & (np.abs(nodes[:,1]) < tol)
idx_sec = np.where(mask_sec)[0]
z_sec = nodes[idx_sec, 2]; ordre_sec = np.argsort(z_sec)
z_ana = np.linspace(-h/2, h/2, 100)
sxx_sec_ana = P * (L - L/2) * z_ana / I_section

axes[2].plot(sxx_sec_ana/1e6, z_ana*1e3, 'b-', lw=2, label='Analytique')
axes[2].plot(stress_nodal[idx_sec[ordre_sec],0]/1e6, z_sec[ordre_sec]*1e3, 'ro-', ms=5, label='Nœuds EF')
axes[2].set_xlabel('σ_xx [MPa]'); axes[2].set_ylabel('Z [mm]')
axes[2].set_title('Profil σ_xx (x=L/2)'); axes[2].legend(); axes[2].grid(alpha=0.3)

plt.tight_layout()
fig.savefig('profils_poutre.png', dpi=150, bbox_inches='tight')
plt.show()
```

</details>


{{< fig "notebooks/visualisation-c3d8/fig-24-6.png" >}}


---
## 9. Écriture du fichier VTU

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def ecrire_vtu(filename, nodes, elements, point_data=None, vtk_cell_type=12):
    """Écrit un fichier VTU en ASCII pur (aucune dépendance VTK)."""
    n_pts, n_cells = len(nodes), len(elements)
    npc = elements.shape[1]
    if point_data is None: point_data = {}

    with open(filename, 'w') as f:
        f.write('<?xml version="1.0"?>\n')
        f.write('<VTKFile type="UnstructuredGrid" version="0.1" byte_order="LittleEndian">\n')
        f.write('  <UnstructuredGrid>\n')
        f.write(f'    <Piece NumberOfPoints="{n_pts}" NumberOfCells="{n_cells}">\n')
        f.write('      <Points>\n        <DataArray type="Float64" NumberOfComponents="3" format="ascii">\n')
        for nd in nodes:
            f.write(f'          {nd[0]:.10e} {nd[1]:.10e} {nd[2]:.10e}\n')
        f.write('        </DataArray>\n      </Points>\n      <Cells>\n')
        f.write('        <DataArray type="Int32" Name="connectivity" format="ascii">\n')
        for el in elements:
            f.write('          ' + ' '.join(str(int(n)) for n in el) + '\n')
        f.write('        </DataArray>\n')
        f.write('        <DataArray type="Int32" Name="offsets" format="ascii">\n')
        f.write('          ' + ' '.join(str((i+1)*npc) for i in range(n_cells)) + '\n')
        f.write('        </DataArray>\n')
        f.write('        <DataArray type="Int8" Name="types" format="ascii">\n')
        f.write('          ' + ' '.join([str(vtk_cell_type)]*n_cells) + '\n')
        f.write('        </DataArray>\n      </Cells>\n')
        if point_data:
            f.write('      <PointData>\n')
            for name, data in point_data.items():
                data = np.asarray(data)
                nc = 1 if data.ndim == 1 else data.shape[1]
                f.write(f'        <DataArray type="Float64" Name="{name}" NumberOfComponents="{nc}" format="ascii">\n')
                for row in (data if data.ndim > 1 else data.reshape(-1,1)):
                    f.write('          ' + ' '.join(f'{v:.10e}' for v in row) + '\n')
                f.write('        </DataArray>\n')
            f.write('      </PointData>\n')
        f.write('    </Piece>\n  </UnstructuredGrid>\n</VTKFile>\n')

    print(f"✓ {filename} ({n_pts} nœuds, {n_cells} éléments, type VTK {vtk_cell_type})")


ecrire_vtu('poutre_C3D8.vtu', nodes, elements, point_data={
    'Displacement': disp_nodal,
    'Stress': stress_nodal,
    'VonMises': vm_nodal,
}, vtk_cell_type=12)
```

</details>


<pre class="nb-out">✓ poutre_C3D8.vtu (275 nœuds, 160 éléments, type VTK 12)</pre>


---
## 10. Fichier CalculiX (.inp)

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def generer_inp(filename, nodes, elements, L, E, nu, P):
    """Génère un fichier .inp CalculiX pour la poutre cantilever (C3D8)."""
    tol = 1e-6
    fix = np.where(np.abs(nodes[:,0]) < tol)[0]
    load = np.where(np.abs(nodes[:,0] - L) < tol)[0]
    f_n = -P / len(load)

    with open(filename, 'w') as f:
        f.write(f'** Poutre cantilever C3D8 — L={L}, P={P}N\n')
        f.write('*NODE\n')
        for i, (x,y,z) in enumerate(nodes):
            f.write(f'{i+1}, {x:.10f}, {y:.10f}, {z:.10f}\n')
        f.write('*ELEMENT, TYPE=C3D8, ELSET=POUTRE\n')
        for i, el in enumerate(elements):
            f.write(f'{i+1}, ' + ', '.join(str(int(n)+1) for n in el) + '\n')
        f.write('*MATERIAL, NAME=ACIER\n*ELASTIC\n')
        f.write(f'{E}, {nu}\n')
        f.write('*SOLID SECTION, ELSET=POUTRE, MATERIAL=ACIER\n')
        f.write('*NSET, NSET=FIX\n')
        f.write(', '.join(str(i+1) for i in fix) + '\n')
        f.write('*STEP\n*STATIC\n')
        f.write('*BOUNDARY\nFIX, 1, 3, 0.0\n')
        f.write('*CLOAD\n')
        for idx in load:
            f.write(f'{idx+1}, 3, {f_n:.6f}\n')
        f.write('*NODE FILE\nU\n*EL FILE\nS\n*END STEP\n')
    print(f'✓ {filename} — exécuter : ccx {filename.replace(".inp","")}')

generer_inp('poutre_cantilever.inp', nodes, elements, L, E, nu, P)
```

</details>


<pre class="nb-out">✓ poutre_cantilever.inp — exécuter : ccx poutre_cantilever</pre>


---
## 11. Synthèse

### Ce qu'il faut retenir

**Déplacements aux nœuds :** Inconnues directes du problème EF. Valeur unique par nœud, pas de moyennation. Interpolation trilinéaire : $\mathbf{u} = \sum N_i \mathbf{u}_i$.

**Contraintes aux nœuds :** Grandeurs dérivées. Calculées aux points de Gauss, extrapolées puis moyennées. La discontinuité inter-éléments indique la qualité du maillage.

**Fonctions de forme C3D8 :** $N_i = \frac{1}{8}(1+\xi_i\xi)(1+\eta_i\eta)(1+\zeta_i\zeta)$ — simples mais suffisantes pour un maillage voxel.

**Format VTU :** Type 12 (`VTK_HEXAHEDRON`), 8 nœuds par élément, même convention CalculiX (offset 0/1).

**Limitation du C3D8 :** L'interpolation trilinéaire peut poser des problèmes en flexion. En pratique, on utilise souvent le C3D8I (incompatible modes) ou le C3D8R (intégration réduite) pour améliorer la précision, ou on raffine le maillage.
