---
title: "DeepXDE : premier pas vers les PINNs"
description: "Notebook interactif MICADO : apprendre une fonction depuis un jeu de données, puis résoudre une EDP avec un vrai PINN, entraînés dans le navigateur."
vue: "nb"
url: "/prototypes/deepxde-dataset/"
notebook: "notebooks/deepxde-dataset.ipynb"
labs_js: ["deepxde-data", "nn", "pinn"]
dependances: "DeepXDE (PyTorch)"
---

Notebook pédagogique reproduisant et commentant l'exemple officiel de DeepXDE :
https://deepxde.readthedocs.io/en/latest/demos/function/dataset.html

Conçu pour s'exécuter directement sur **Google Colab** (CPU suffit, ~2–5 min).

## Introduction : qu'est-ce qu'un PINN ?

**PINN** = *Physics-Informed Neural Network* (Raissi, Perdikaris & Karniadakis, 2017–2019).

L'idée centrale : utiliser un réseau de neurones $u_\theta(x, t)$ comme **approximateur universel** de la solution d'une équation aux dérivées partielles (EDP), et entraîner ce réseau non pas seulement à coller à des données, mais aussi à **satisfaire l'équation physique**.

On entraîne donc en minimisant une fonction de perte composite :

$$
\mathcal{L}(\theta) \;=\; \underbrace{\mathcal{L}_{\text{data}}}_{\text{erreur sur les mesures}} \;+\; \underbrace{\mathcal{L}_{\text{PDE}}}_{\text{résidu de l'EDP}} \;+\; \underbrace{\mathcal{L}_{\text{BC/IC}}}_{\text{conditions aux bords/initiales}}
$$

Le résidu de l'EDP est calculé via **différentiation automatique** : on dérive le réseau lui-même par rapport à ses entrées $(x, t)$. C'est ce qui rend les PINNs élégants — pas de maillage nécessaire.

**Pourquoi c'est intéressant ?**
- On unifie *deep learning* et *équations différentielles*.
- On peut résoudre des problèmes *directs* (trouver $u$ étant donné l'EDP) et *inverses* (estimer un paramètre physique à partir de données).
- Le maillage "disparaît", ce qui est précieux en grande dimension ou pour des géométries compliquées.

### Et cet exemple, est-ce un PINN ?

**Pas encore.** Ce premier notebook (d'autres vont suivre) fait uniquement de l'approximation de fonction : on apprend $y = f(x)$ depuis un jeu de données, sans aucune information physique. C'est la **brique de base** : un PINN est un réseau de ce type, auquel on **ajoute** une perte physique. Une fois cette étape comprise, le passage au vrai PINN est très simple (voir la cellule finale).

## 1. Installation de DeepXDE

**Ce qu'on fait :** on installe la bibliothèque `deepxde`. Sur Colab, Python, NumPy, Matplotlib, TensorFlow et PyTorch sont déjà présents, donc l'install est normalement relativement rapide.

**Pourquoi DeepXDE ?** C'est la bibliothèque de référence pour les PINNs : elle masque les détails de la différentiation automatique, fournit des géométries, des conditions aux bords toutes faites, et fonctionne au-dessus de TensorFlow, PyTorch, JAX ou PaddlePaddle.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
!pip install -q deepxde
```

</details>


### 1bis. Choix du backend

DeepXDE est une couche d'abstraction — le calcul tensoriel et la différentiation automatique sont effectués par un backend au choix.

| Backend | Quand l'utiliser |
|---|---|
| `tensorflow.compat.v1` | Backend historique de DeepXDE, le plus testé sur les exemples anciens |
| `tensorflow` | TF 2.x moderne |
| `pytorch` | Le plus populaire actuellement, très bonne intégration Colab |
| `jax` | Très rapide grâce à la compilation XLA |
| `paddle` | Pour les utilisateurs de PaddlePaddle |

La variable d'environnement `DDE_BACKEND` doit être positionnée **avant** d'importer DeepXDE.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
import os
os.environ["DDE_BACKEND"] = "pytorch"  # essaie "tensorflow" si problème

import deepxde as dde
print("DeepXDE version :", dde.__version__)
print("Backend actif  :", dde.backend.backend_name)
```

</details>


## 2. Récupération des datasets

**Ce qu'on fait :** on télécharge deux fichiers texte depuis le dépôt GitHub de DeepXDE :
- `dataset.train` : couples $(x, y)$ d'entraînement
- `dataset.test` : couples $(x, y)$ utilisés uniquement pour évaluer la généralisation

**Pourquoi séparer train et test ?** C'est l'une des bonnes pratiques du ML : on évalue toujours la qualité d'un modèle sur des données **qu'il n'a jamais vues**, pour détecter le sur-apprentissage (le modèle qui mémorise au lieu d'apprendre la fonction sous-jacente).

<details class="nb-code"><summary>Voir le code Python</summary>

```python
!mkdir -p dataset
!wget -q -O dataset/dataset.train https://raw.githubusercontent.com/lululxvi/deepxde/master/examples/dataset/dataset.train
!wget -q -O dataset/dataset.test  https://raw.githubusercontent.com/lululxvi/deepxde/master/examples/dataset/dataset.test

print('Aperçu (3 premières lignes du fichier train) :')
!head -3 dataset/dataset.train
print('\nNombre de points :')
!wc -l dataset/dataset.train dataset/dataset.test
```

</details>


### 2bis. Visualisons les données avant tout

Une autre bonne pratique en ML : **toujours regarder ses données d'entrées** avant de modéliser. À quoi ressemble la fonction qu'on cherche à apprendre ?

<details class="nb-code"><summary>Voir le code Python</summary>

```python
import numpy as np
import matplotlib.pyplot as plt

train = np.loadtxt('dataset/dataset.train')
test  = np.loadtxt('dataset/dataset.test')

fig, ax = plt.subplots(figsize=(7, 4))
ax.scatter(train[:, 0], train[:, 1], s=8, label=f'train (n={len(train)})')
ax.scatter(test[:, 0],  test[:, 1],  s=8, label=f'test  (n={len(test)})', alpha=0.6)
ax.set_xlabel('x'); ax.set_ylabel('y')
ax.set_title('Données : la fonction à apprendre')
ax.legend(); ax.grid(alpha=0.3)
plt.show()
```

</details>


{{< fig "notebooks/deepxde-dataset/fig-09-1.png" >}}


## 3. Définition du dataset DeepXDE

**Ce qu'on fait :** on emballe les fichiers texte dans l'objet `dde.data.DataSet`, qui sait :
1. lire les fichiers,
2. extraire la/les colonne(s) d'entrée (`col_x`) et de sortie (`col_y`),
3. **standardiser** les données (`standardize=True`), c'est-à-dire les recentrer et les réduire (moyenne 0, écart-type 1).

**Pourquoi standardiser ?** Les réseaux de neurones convergent beaucoup mieux quand les entrées et les sorties ont des ordres de grandeur similaires. Une entrée à $10^6$ et une sortie à $10^{-3}$ peuvent poser problèùe. La standardisation est une bonne pratique quasi systématique.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
fname_train = "dataset/dataset.train"
fname_test  = "dataset/dataset.test"

data = dde.data.DataSet(
    fname_train=fname_train,
    fname_test=fname_test,
    col_x=(0,),       # colonne 0 = entrée x
    col_y=(1,),       # colonne 1 = sortie y
    standardize=True, # recentrage/réduction automatiques
)
```

</details>


## 4. Architecture du réseau de neurones

**Ce que l'on fait :** on définit un réseau *totalement connecté* (FNN — *Feed-forward Neural Network*) avec :
- 1 neurone en entrée (x),
- 3 couches cachées de 50 neurones,
- 1 neurone en sortie (y),
- fonction d'activation appliquée à chaque neurone des couches cachées : activation du paramètre `tanh` (à la sortie de chaque couche cachée, applique `tanh` au résultat avant de le passer à la couche suivante)
- initialisation des poids selon Glorot (Xavier Glorot, 2010).

**Pourquoi ces choix ?**
- **Petit réseau** (~5 000 paramètres) : on n'a besoin d'approximer qu'une fonction 1D régulière. Trop gros = sur-apprentissage et entraînement lent.
- **`tanh`** : activation lisse et indéfiniment dérivable. Crucial pour les **vrais PINNs** car on va dériver le réseau plusieurs fois par rapport à $x$. Avec `relu` (non dérivable en 0 et dérivée nulle ailleurs), les dérivées d'ordre supérieur deviennent nulles ou indéfinies.
- **Glorot normal** : initialisation qui maintient la variance du signal stable d'une couche à l'autre, évite les gradients qui trop importants ou trop petits.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
layer_size  = [1] + [50] * 3 + [1]   # [entrée, cachée, cachée, cachée, sortie]
activation  = "tanh"
initializer = "Glorot normal"

net = dde.nn.FNN(layer_size, activation, initializer)
print('Architecture :', layer_size)
```

</details>


<pre class="nb-out">Architecture : [1, 50, 50, 50, 1]</pre>


## 5. Compilation du modèle

**Ce qu'on fait :** on associe les données et le réseau dans un objet `dde.Model`, puis on choisit l'optimiseur, le taux d'apprentissage et les métriques.

**Optimiseur Adam :** descente de gradient stochastique adaptive. Il combine *momentum* (inertie) et adaptation par paramètre. C'est le choix par défaut robuste en deep learning.

**Learning rate $10^{-3}$ :** valeur de départ standard pour Adam. Plus grand → convergence rapide mais instable ; plus petit → convergence lente mais stable.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
model = dde.Model(data, net)
model.compile("adam", lr=0.001, metrics=["l2 relative error"])
```

</details>


## 6. Entraînement

**Ce qu'on fait :** 50 000 itérations de descente de gradient. À chaque itération, DeepXDE :
1. fait passer les points d'entraînement dans le réseau (*forward pass*),
2. calcule la perte (ici une MSE entre prédiction et cible),
3. calcule le gradient de la perte par rapport aux poids (*backward pass* via différentiation automatique),
4. met à jour les poids selon Adam.

**Le détail qui annonce les PINNs :** cette même mécanique de différentiation automatique, qui sert ici à dériver la perte par rapport aux **poids**, sera utilisée dans un vrai PINN pour dériver la sortie du réseau par rapport à ses **entrées** $(x, t)$ — c'est ainsi qu'on calcule $\partial_t u$, $\partial_{xx} u$, etc., qui apparaissent dans l'EDP.

Le calcul doit prendre ~2–5 min sur Colab CPU.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
losshistory, train_state = model.train(iterations=50000)
```

</details>


## 7. Visualisation des résultats

**Ce qu'on fait :** `dde.saveplot` génère deux figures essentielles :
- **Courbe de perte** (train + test) en fonction des itérations : permet de détecter un sous-apprentissage (perte trop élevée) ou un sur-apprentissage (l'écart train/test diverge).
- **Prédiction vs vérité terrain** : permet de juger qualitativement le résultat.

Les fichiers `loss.dat`, `train.dat`, `test.dat` sont aussi sauvegardés dans le dossier courant — utile pour rejouer les courbes ou les inclure dans un rapport.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
dde.saveplot(losshistory, train_state, issave=True, isplot=True)
```

</details>


{{< fig "notebooks/deepxde-dataset/fig-19-2.png" >}}


{{< fig "notebooks/deepxde-dataset/fig-19-3.png" >}}


{{< lab "regression" >}}


## 8. Et maintenant, passons à un *vrai* PINN

L'exemple ci-dessus est de la **régression supervisée pure** : on a des données $(x_i, y_i)$ et on minimise une MSE (Mean Squared Error = erreur quadratique moyenne).

Un PINN ajoute une **contrainte physique**. Imaginons qu'on cherche à résoudre l'**équation de la chaleur 1D stationnaire** :
$$
-\frac{d^2 u}{dx^2} = f(x), \quad x \in [0, 1], \qquad u(0) = u(1) = 0
$$
avec $f(x) = \pi^2 \sin(\pi x)$ (solution analytique $u(x) = \sin(\pi x)$, ce qui permettra de vérifier).

Code DeepXDE équivalent :

<details class="nb-code"><summary>Voir le code Python</summary>

```python
import numpy as np
import deepxde as dde

# 1. EDP : résidu = d²u/dx² + π² sin(πx)
def pde(x, u):
    du_xx = dde.grad.hessian(u, x)
    return du_xx + (np.pi ** 2) * dde.backend.sin(np.pi * x)

# 2. Géométrie : segment [0, 1]
geom = dde.geometry.Interval(0, 1)

# 3. Conditions aux bords : u(0) = u(1) = 0
def boundary(x, on_boundary):
    return on_boundary
bc = dde.icbc.DirichletBC(geom, lambda x: 0, boundary)

# 4. Problème PINN : 16 points de collocation + 2 points au bord
data_pinn = dde.data.PDE(
    geom, pde, bc,
    num_domain=16,
    num_boundary=2,
    solution=lambda x: np.sin(np.pi * x),   # pour calculer l'erreur
    num_test=100,
)

# 5. Même type de réseau, même optimiseur — seul le contenu de la perte change
net_pinn = dde.nn.FNN([1] + [50] * 3 + [1], "tanh", "Glorot normal")
model_pinn = dde.Model(data_pinn, net_pinn)
model_pinn.compile("adam", lr=0.001, metrics=["l2 relative error"])
losshistory, train_state = model_pinn.train(iterations=10000)
dde.saveplot(losshistory, train_state, issave=False, isplot=True)
```

</details>


{{< fig "notebooks/deepxde-dataset/fig-21-4.png" >}}


{{< fig "notebooks/deepxde-dataset/fig-21-5.png" >}}


{{< lab "pinn-poisson" >}}


### Comparons les deux approches

| | Exemple 1 (dataset) | Exemple 2 (PINN) |
|---|---|---|
| Connaît-on l'équation ? | Non | Oui |
| Source d'information | Données expérimentales | EDP + conditions aux bords |
| Perte | $\sum (u_\theta(x_i) - y_i)^2$ | $\sum r_\text{PDE}^2 + \sum r_\text{BC}^2$ |
| Dérivées du réseau | Aucune (sortie directe) | Plusieurs ordres par rapport à $x$ |
| Données requises | Beaucoup | Aucune (problème direct) |

**La force des PINNs :** ils peuvent aussi combiner *les deux* — une perte qui contient un terme données et un terme physique. C'est particulièrement puissant pour les **problèmes inverses** : à partir de quelques mesures, retrouver un paramètre physique (viscosité, coefficient de diffusion, etc.) tout en résolvant l'EDP.

## 9. Exercices pédagogiques suggérés

Sur l'exemple 1 (régression depuis dataset) :

1. **Capacité du réseau.** Faire varier la profondeur (1 → 6 couches) et la largeur (10, 50, 200). À partir de quand le réseau sur-apprend ?
2. **Activation.** Remplacer `tanh` par `relu`, `sin`, `silu`. Tracer la prédiction : quelle régularité observe-t-on ?
3. **Learning rate.** Tester $10^{-2}$, $10^{-3}$, $10^{-4}$. Lequel diverge ? Lequel converge le mieux ?
4. **Sans standardisation.** Passer `standardize=False`. Combien d'itérations pour atteindre la même erreur ?
5. **Affinage L-BFGS.** Après Adam, ajouter `model.compile("L-BFGS"); model.train()` et comparer.

Sur l'exemple 2 (PINN Poisson) :

6. **Nombre de points de collocation.** Faire varier `num_domain` de 8 à 256. Tracer l'erreur L2 finale en fonction de ce nombre.
7. **Changer le terme source** $f(x)$ et adapter la solution analytique pour vérifier (ex : $f(x) = e^x$, solution à trouver).

## 10. Pour aller plus loin

- **Article fondateur** : Raissi, Perdikaris, Karniadakis (2019), *Physics-informed neural networks*, J. Comput. Phys., 378, 686–707.
- **Doc DeepXDE — problèmes directs** : https://deepxde.readthedocs.io/en/latest/demos/pinn_forward.html
- **Doc DeepXDE — problèmes inverses** : https://deepxde.readthedocs.io/en/latest/demos/pinn_inverse.html
- **Limites connues des PINNs** : difficultés sur les EDP raides, sur les hautes fréquences, équilibrage des pertes — sujet de recherche actif (loss balancing, NTK, causal training, etc.).
- **Article fondateur** : Glorot, X., & Bengio, Y. (2010). Understanding the difficulty of training deep feedforward neural networks. In Proceedings of the Thirteenth International Conference on Artificial Intelligence and Statistics (AISTATS), PMLR 9:249–256, Sardinia, Italy.
Accessible librement ici : https://proceedings.mlr.press/v9/glorot10a.html (PDF officiel de PMLR)
