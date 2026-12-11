---
title: "Décoder le post-traitement EF : géométrie, magnitude et fonctions de forme"
description: "Notebook interactif MICADO : comment un visualisateur (type ParaView) déforme la maille, calcule |u| et Von Mises, et interpole les valeurs nodales."
vue: "nb"
url: "/prototypes/post-traitement-ef/"
notebook: "notebooks/post-traitement-ef.ipynb"
labs_js: ["posttraitement"]
dependances: ""
---

Ce notebook simule le processus complet d'un visualisateur post-calcul (type ParaView) pour des éléments issus de CalculiX (C3D8).

### Objectifs :
1. **Déplacement Géométrique** : Modification de la position des nœuds (Warp).
2. **Déplacement moyen** : Calcul de la norme $| |\vec{u}| |$ pour la couleur.
3. **Contraintes de Von Mises** : Conversion du tenseur en scalaire.
4. **Interpolation (Fonctions de Forme)** : Calcul des valeurs entre les nœuds pour le rendu final.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.tri as tri

# --- 1. CONFIGURATION INITIALE ---
# Un triangle de référence (Face d'un élément C3D8)
nodes = np.array([
    [0.0, 0.0],
    [1.0, 0.0],
    [0.5, 0.866]
])
triangles = [[0, 1, 2]]
```

</details>


## 2. Déplacements : Géométrie et Magnitude
Le déplacement agit sur deux plans : il déforme la maille et sert de champ de couleur.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Vecteurs déplacements (issus de 'DISP' dans le VTU)
u_vectors = np.array([
    [0.00, 0.00],
    [0.15, 0.5],
    [0.05, -0.20]
])

# A. Norme du déplacement (Magnitude pour la couleur)
u_magnitude = np.sqrt(np.sum(u_vectors**2, axis=1))

# B. Déformation (Warp)
scale_factor = 1.0
deformed_nodes = nodes + (u_vectors * scale_factor)

print(f"Magnitudes aux nœuds : {u_magnitude}")
```

</details>


<pre class="nb-out">Magnitudes aux nœuds : [0.         0.52201533 0.20615528]</pre>


## 3. Contraintes de Von Mises
Calcul du scalaire à partir du tenseur nodale.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def get_von_mises(sxx, syy, szz, sxy, syz, szx):
    return np.sqrt(0.5 * ((sxx-syy)**2 + (syy-szz)**2 + (szz-sxx)**2 + 6*(sxy**2 + syz**2 + szx**2)))

# Tenseurs aux nœuds
tensors = [
    [250, 60, 20, 40, 0, 0],
    [150, 30, 10, 20, 0, 0],
    [80, 20, 5, 10, 0, 0]
]

vm_values = [get_von_mises(*t) for t in tensors]
```

</details>


## 4. Fonctions de Forme Linéaires (Le moteur de l'affichage)
C'est la partie importante pour le visualisateur. Ces fonctions définissent comment la valeur est interpolée à l'intérieur de l'élément pour chaque pixel affiché.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def shape_functions_T3(r, s):
    """
    Retourne les fonctions de forme pour un triangle linéaire.
    r, s : coordonnées barycentriques locales (0 à 1)
    """
    N0 = 1 - r - s
    N1 = r
    N2 = s
    return np.array([N0, N1, N2])

def interpolate_field(r, s, nodal_values):
    """Applique l'interpolation à n'importe quel champ (Von Mises ou Magnitude)"""
    N = shape_functions_T3(r, s)
    return np.dot(N, nodal_values)

# Exemple d'utilisation :
# Quelle est la valeur de Von Mises au centre exact (r=1/3, s=1/3) ?
val_interp = interpolate_field(1/3, 1/3, vm_values)
print(f"Von Mises interpolé au centre : {val_interp:.2f} MPa")
```

</details>


<pre class="nb-out">Von Mises interpolé au centre : 143.45 MPa</pre>


## 5. Rendu Graphique Final
Affichage des deux champs sur la géométrie déformée.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(16, 6))

# --- Gauche : Déplacement moyen ---
triang_def = tri.Triangulation(deformed_nodes[:,0], deformed_nodes[:,1], triangles)
img1 = ax1.tripcolor(triang_def, u_magnitude, shading='gouraud', cmap='plasma')
ax1.set_title("Magnitude du Déplacement (|u|)")
fig.colorbar(img1, ax=ax1, label='mm')

# --- Droite : Contraintes de Von Mises ---
img2 = ax2.tripcolor(triang_def, vm_values, shading='gouraud', cmap='jet')
ax2.set_title("Contraintes de Von Mises")
fig.colorbar(img2, ax=ax2, label='MPa')

for ax in [ax1, ax2]:
    ax.triplot(tri.Triangulation(nodes[:,0], nodes[:,1], triangles), 'k--', alpha=0.2)
    ax.axis('equal')

plt.tight_layout()
plt.show()
```

</details>


{{< lab "posttraitement" >}}

