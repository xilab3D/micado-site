---
title: "Comprendre les PINNs sur un cas concret : l'équation de la chaleur 1D"
description: "Notebook interactif MICADO : un réseau de neurones informé par la physique résout l'équation de la chaleur, avec un mini-PINN entraîné dans le navigateur."
vue: "nb"
url: "/prototypes/pinn-chaleur-1d/"
notebook: "notebooks/pinn-chaleur-1d.ipynb"
labs_js: ["nn", "pinn"]
dependances: "PyTorch"
---

## Pourquoi ce notebook ?

Les **PINNs** (*Physics-Informed Neural Networks*, Raissi et al. 2019) sont à la croisée de deux mondes :
- les **éléments finis / volumes finis**, qui résolvent une EDP en discrétisant le domaine,
- les **réseaux de neurones**, qui apprennent à partir de données.

L'idée centrale est simple : au lieu de discrétiser le domaine en un maillage, on cherche la solution $u(x,t)$ sous la forme d'un **réseau de neurones** $u_\theta(x,t)$, et on entraîne ce réseau pour qu'il **respecte l'équation aux dérivées partielles (EDP)**, ainsi que les conditions initiales et aux limites.

Pas de maillage, pas de schéma numérique, pas de matrice à inverser. La physique est imposée via la **fonction de perte**.

Ce notebook déroule la méthode pas à pas sur l'équation de la chaleur 1D, qui possède une solution analytique : on peut donc comparer la prédiction du PINN à la vérité.

*Pré-requis : Python, bases de PyTorch, notion de gradient et de back-propagation.*

## 1. Le principe en une image

Un réseau de neurones classique apprend à partir de **données** : on lui donne des couples $(x, y)$ et il minimise $\| y - f_\theta(x) \|^2$.

Un PINN, lui, apprend à partir de la **physique**. Pour une EDP $\mathcal{N}[u] = 0$ avec conditions initiales/limites, on construit une fonction de perte composite :

$$
\mathcal{L}(\theta) = \underbrace{\lambda_{\text{pde}} \, \mathcal{L}_{\text{pde}}}_{\text{respect de l'EDP}} + \underbrace{\lambda_{\text{ic}} \, \mathcal{L}_{\text{ic}}}_{\text{condition initiale}} + \underbrace{\lambda_{\text{bc}} \, \mathcal{L}_{\text{bc}}}_{\text{conditions aux limites}}
$$

où chaque terme est l'erreur quadratique évaluée sur un nuage de **points de collocation** (tirés au hasard dans le domaine, sur les bords, à $t=0$).

Les **dérivées** de $u_\theta$ par rapport à $x$ et $t$ sont calculées par **différentiation automatique** (autograd PyTorch). C'est le point clé : pas de différences finies, pas d'erreur de troncature.

## 2. Le cas d'étude : équation de la chaleur 1D

$$
\frac{\partial u}{\partial t} = \alpha \, \frac{\partial^2 u}{\partial x^2}, \qquad x \in [0, L], \quad t \in [0, T]
$$

- **Condition initiale** : $u(x, 0) = \sin(\pi x / L)$
- **Conditions aux limites** : $u(0, t) = u(L, t) = 0$ (Dirichlet homogène)

**Solution analytique** (séparation de variables) :

$$
u(x, t) = \sin\!\left(\frac{\pi x}{L}\right) \exp\!\left(-\alpha \left(\frac{\pi}{L}\right)^{\!2} t\right)
$$

C'est notre **étalon** : on comparera la prédiction du PINN à cette solution exacte.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
import numpy as np
import torch
import torch.nn as nn
import matplotlib.pyplot as plt

torch.manual_seed(42)
np.random.seed(42)

device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
print(f"Device : {device}")
```

</details>


## 3. Paramètres physiques et numériques

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Paramètres physiques
alpha = 0.1   # diffusivité thermique (m^2/s, valeur arbitraire)
L = 1.0       # longueur du domaine
T = 1.0       # temps final de simulation

# Paramètres du PINN
N_HIDDEN = 32     # neurones par couche cachée
N_LAYERS = 4      # nombre de couches cachées
N_PDE = 2000      # points de collocation pour le résidu PDE
N_IC  = 200       # points pour la condition initiale
N_BC  = 200       # points pour chacune des deux frontières
N_EPOCHS = 5000
LR = 1e-3
```

</details>


## 4. Solution analytique de référence

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def u_exact(x, t, alpha=alpha, L=L):
    """Solution analytique de l'équation de la chaleur 1D."""
    return np.sin(np.pi * x / L) * np.exp(-alpha * (np.pi / L)**2 * t)
```

</details>


{{< lab "chaleur-exacte" >}}


## 5. Architecture du réseau

Un MLP simple : 2 entrées $(x, t)$, plusieurs couches cachées avec activation **tanh** (lisse, donc dérivable plusieurs fois — important pour calculer $\partial^2 u / \partial x^2$), et une sortie scalaire $u$.

On **n'a pas besoin** d'un gros réseau pour un cas 1D simple. La taille du réseau doit être adaptée à la complexité de la solution, pas à la dimension de l'espace.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
class PINN(nn.Module):
    def __init__(self, n_hidden=N_HIDDEN, n_layers=N_LAYERS):
        super().__init__()
        layers = [nn.Linear(2, n_hidden), nn.Tanh()]
        for _ in range(n_layers - 1):
            layers += [nn.Linear(n_hidden, n_hidden), nn.Tanh()]
        layers += [nn.Linear(n_hidden, 1)]
        self.net = nn.Sequential(*layers)

    def forward(self, x, t):
        return self.net(torch.cat([x, t], dim=1))

model = PINN().to(device)
n_params = sum(p.numel() for p in model.parameters())
print(f"Nombre de paramètres du réseau : {n_params}")
```

</details>


<pre class="nb-out">Nombre de paramètres du réseau : 3297</pre>


## 6. Le résidu de l'EDP par différentiation automatique

On calcule $\partial u / \partial t$, $\partial u / \partial x$ puis $\partial^2 u / \partial x^2$ via `torch.autograd.grad`. Le résidu est :

$$
r(x, t) = \frac{\partial u_\theta}{\partial t} - \alpha \, \frac{\partial^2 u_\theta}{\partial x^2}
$$

Si le réseau respecte l'EDP, alors $r \approx 0$ partout dans le domaine.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
def pde_residual(model, x, t, alpha):
    """Calcule le résidu de l'équation de la chaleur en (x, t)."""
    x = x.requires_grad_(True)
    t = t.requires_grad_(True)
    u = model(x, t)

    grads_u = torch.autograd.grad(u, (x, t),
                                  grad_outputs=torch.ones_like(u),
                                  create_graph=True)
    u_x, u_t = grads_u[0], grads_u[1]

    u_xx = torch.autograd.grad(u_x, x,
                               grad_outputs=torch.ones_like(u_x),
                               create_graph=True)[0]

    return u_t - alpha * u_xx
```

</details>


## 7. Génération des points de collocation

Trois nuages de points :
- **PDE** : points tirés au hasard dans le domaine $[0, L] \times [0, T]$ (où on impose le résidu $\approx 0$),
- **IC** : points sur la ligne $t = 0$ (où on impose la condition initiale),
- **BC** : points sur les deux bords $x = 0$ et $x = L$ (où on impose Dirichlet).

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Points de collocation pour l'EDP (intérieur du domaine)
x_pde = torch.rand(N_PDE, 1, device=device) * L
t_pde = torch.rand(N_PDE, 1, device=device) * T

# Condition initiale : t = 0
x_ic = torch.rand(N_IC, 1, device=device) * L
t_ic = torch.zeros(N_IC, 1, device=device)
u_ic_target = torch.sin(np.pi * x_ic / L)

# Conditions aux limites : x = 0 et x = L
t_bc = torch.rand(N_BC, 1, device=device) * T
x_bc_0 = torch.zeros(N_BC, 1, device=device)
x_bc_L = torch.full((N_BC, 1), L, device=device)

# Visualisation des points
fig, ax = plt.subplots(figsize=(8, 4))
ax.scatter(x_pde.cpu(), t_pde.cpu(), s=2, color='gray', alpha=0.4, label=f'PDE ({N_PDE})')
ax.scatter(x_ic.cpu(),  t_ic.cpu(),  s=8, color='green', label=f'IC ({N_IC})')
ax.scatter(x_bc_0.cpu(), t_bc.cpu(), s=8, color='red',   label=f'BC x=0 ({N_BC})')
ax.scatter(x_bc_L.cpu(), t_bc.cpu(), s=8, color='blue',  label=f'BC x=L ({N_BC})')
ax.set_xlabel('x'); ax.set_ylabel('t'); ax.set_title('Points de collocation')
ax.legend(loc='upper right'); plt.show()
```

</details>


{{< fig "notebooks/pinn-chaleur-1d/fig-13-1.png" >}}


## 8. Boucle d'entraînement

À chaque epoch, on calcule les trois termes de la perte et on rétropropage. On garde l'historique pour visualiser la convergence.

*Note : on peut pondérer les termes ($\lambda_{ic}$, $\lambda_{bc}$ plus grands si le réseau "oublie" la condition initiale). Pour ce cas simple, on garde des poids unitaires.*

<details class="nb-code"><summary>Voir le code Python</summary>

```python
optimizer = torch.optim.Adam(model.parameters(), lr=LR)
history = {"total": [], "pde": [], "ic": [], "bc": []}

for epoch in range(N_EPOCHS):
    optimizer.zero_grad()

    # 1. Résidu de l'EDP
    res = pde_residual(model, x_pde.clone(), t_pde.clone(), alpha)
    loss_pde = (res**2).mean()

    # 2. Condition initiale
    u_ic_pred = model(x_ic, t_ic)
    loss_ic = ((u_ic_pred - u_ic_target)**2).mean()

    # 3. Conditions aux limites
    u_bc_0 = model(x_bc_0, t_bc)
    u_bc_L = model(x_bc_L, t_bc)
    loss_bc = (u_bc_0**2).mean() + (u_bc_L**2).mean()

    loss = loss_pde + loss_ic + loss_bc
    loss.backward()
    optimizer.step()

    history["total"].append(loss.item())
    history["pde"].append(loss_pde.item())
    history["ic"].append(loss_ic.item())
    history["bc"].append(loss_bc.item())

    if epoch % 500 == 0 or epoch == N_EPOCHS - 1:
        print(f"Epoch {epoch:5d} | total={loss.item():.2e} | pde={loss_pde.item():.2e} | ic={loss_ic.item():.2e} | bc={loss_bc.item():.2e}")
```

</details>


<pre class="nb-out">Epoch     0 | total=6.04e-01 | pde=4.76e-04 | ic=5.93e-01 | bc=1.07e-02
Epoch   500 | total=4.17e-04 | pde=3.42e-04 | ic=1.20e-05 | bc=6.28e-05
Epoch  1000 | total=2.40e-04 | pde=1.33e-04 | ic=3.96e-05 | bc=6.71e-05
Epoch  1500 | total=1.13e-04 | pde=8.66e-05 | ic=5.14e-06 | bc=2.11e-05
Epoch  2000 | total=9.20e-05 | pde=7.14e-05 | ic=4.02e-06 | bc=1.66e-05
Epoch  2500 | total=3.05e-04 | pde=6.48e-05 | ic=6.11e-05 | bc=1.79e-04
Epoch  3000 | total=6.59e-05 | pde=5.23e-05 | ic=2.25e-06 | bc=1.14e-05
Epoch  3500 | total=5.73e-05 | pde=4.42e-05 | ic=3.15e-06 | bc=9.95e-06
Epoch  4000 | total=4.90e-05 | pde=3.95e-05 | ic=1.34e-06 | bc=8.23e-06
Epoch  4500 | total=4.11e-05 | pde=3.31e-05 | ic=1.03e-06 | bc=7.05e-06
Epoch  4999 | total=4.04e-05 | pde=2.98e-05 | ic=2.91e-06 | bc=7.69e-06</pre>


## 9. Évaluation : PINN vs solution analytique

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Grille d'évaluation
nx, nt = 100, 100
x_grid = np.linspace(0, L, nx)
t_grid = np.linspace(0, T, nt)
X, Tg = np.meshgrid(x_grid, t_grid)

X_flat = torch.tensor(X.flatten(), dtype=torch.float32, device=device).unsqueeze(1)
T_flat = torch.tensor(Tg.flatten(), dtype=torch.float32, device=device).unsqueeze(1)

model.eval()
with torch.no_grad():
    U_pinn = model(X_flat, T_flat).cpu().numpy().reshape(nt, nx)

U_ex = u_exact(X, Tg)
err = np.abs(U_pinn - U_ex)

print(f"Erreur L2 relative : {np.linalg.norm(err) / np.linalg.norm(U_ex):.4%}")
print(f"Erreur max absolue : {err.max():.4f}")
```

</details>


<pre class="nb-out">Erreur L2 relative : 0.2021%
Erreur max absolue : 0.0052</pre>


<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Cartes 2D : exact, prédit, erreur
fig, axes = plt.subplots(1, 3, figsize=(16, 4))
vmin, vmax = U_ex.min(), U_ex.max()

im0 = axes[0].imshow(U_ex,   extent=[0, L, 0, T], origin='lower', aspect='auto', vmin=vmin, vmax=vmax, cmap='inferno')
axes[0].set_title('Solution analytique'); axes[0].set_xlabel('x'); axes[0].set_ylabel('t'); plt.colorbar(im0, ax=axes[0])

im1 = axes[1].imshow(U_pinn, extent=[0, L, 0, T], origin='lower', aspect='auto', vmin=vmin, vmax=vmax, cmap='inferno')
axes[1].set_title('Prédiction PINN'); axes[1].set_xlabel('x'); plt.colorbar(im1, ax=axes[1])

im2 = axes[2].imshow(err,    extent=[0, L, 0, T], origin='lower', aspect='auto', cmap='viridis')
axes[2].set_title('Erreur absolue |PINN - exact|'); axes[2].set_xlabel('x'); plt.colorbar(im2, ax=axes[2])
plt.tight_layout(); plt.show()
```

</details>


{{< fig "notebooks/pinn-chaleur-1d/fig-18-2.png" >}}


<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Coupes à plusieurs instants
fig, ax = plt.subplots(figsize=(10, 5))
for t_val in [0.0, 0.1, 0.3, 0.5, 1.0]:
    x_eval = torch.tensor(x_grid, dtype=torch.float32, device=device).unsqueeze(1)
    t_eval = torch.full_like(x_eval, t_val)
    with torch.no_grad():
        u_pred = model(x_eval, t_eval).cpu().numpy().flatten()
    u_ex = u_exact(x_grid, t_val)
    line, = ax.plot(x_grid, u_ex, '-',  label=f'exact, t={t_val}')
    ax.plot(x_grid, u_pred, '--', color=line.get_color(), label=f'PINN, t={t_val}')
ax.set_xlabel('x'); ax.set_ylabel('u(x, t)'); ax.set_title('Coupes spatiales à différents instants')
ax.legend(ncol=2); ax.grid(alpha=0.3); plt.show()
```

</details>


{{< fig "notebooks/pinn-chaleur-1d/fig-19-3.png" >}}


<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Évolution de la perte
fig, ax = plt.subplots(figsize=(10, 5))
ax.semilogy(history["total"], label='total', color='black', lw=2)
ax.semilogy(history["pde"],   label='pde',   alpha=0.7)
ax.semilogy(history["ic"],    label='ic',    alpha=0.7)
ax.semilogy(history["bc"],    label='bc',    alpha=0.7)
ax.set_xlabel('epoch'); ax.set_ylabel('loss (log)'); ax.set_title('Évolution des composantes de la perte')
ax.legend(); ax.grid(alpha=0.3, which='both'); plt.show()
```

</details>


{{< fig "notebooks/pinn-chaleur-1d/fig-20-4.png" >}}


{{< lab "pinn-chaleur" >}}


## 10. Discussion : ce qu'il faut retenir

### Ce que le PINN apporte
- **Pas de maillage** : utile en grande dimension (3D + temps + paramètres) où mailler devient prohibitif.
- **Solution continue** : on peut évaluer $u_\theta(x, t)$ en n'importe quel point, sans interpolation.
- **Différentiable** : naturellement utilisable dans des problèmes inverses (identifier $\alpha$ à partir de mesures, par exemple).
- **Hybridation données + physique** : on peut ajouter un terme de perte sur des mesures expérimentales.

### Les pièges à connaître
1. **Convergence lente** : sur ce cas trivial, plusieurs milliers d'epochs sont nécessaires. Comparer au temps de calcul d'un schéma de différences finies (quelques millisecondes) remet les choses en perspective.
2. **Pondération des pertes** : si les conditions initiales/limites sont mal apprises, augmenter $\lambda_{ic}, \lambda_{bc}$ ou utiliser un schéma de pondération adaptatif (SA-PINN, NTK-based weighting).
3. **Gradients pathologiques** : le terme PDE peut dominer numériquement, le réseau "triche" en apprenant la solution triviale $u = 0$. Diagnostiquer en suivant chaque composante de la perte séparément.
4. **Problèmes raides** : convection dominante, chocs, hautes fréquences — les PINNs souffrent. Solutions : domaine décomposé (XPINN), Fourier features, courbes d'apprentissage par étapes.
5. **Pas (encore) compétitif** sur les EDP linéaires standard où la MEF/MVF excelle. Le PINN devient pertinent en **inverse**, **assimilation de données**, **problèmes paramétriques** (résoudre pour toute une famille de $\alpha$ d'un coup).

### Quand utiliser un PINN en bureau d'études ?
- **Identification de paramètres** à partir de mesures (ex: estimer une diffusivité à partir d'un thermocouple).
- **Données rares + physique connue** : le PINN régularise via l'EDP.
- **Problèmes en haute dimension** où le maillage explose.
- **Substitut différentiable** d'un solveur, à insérer dans une boucle d'optimisation.

**À ne pas faire** : remplacer un solveur EF qui marche bien par un PINN "parce que c'est de l'IA". Ce n'est ni plus rapide, ni plus précis, ni plus fiable sur les cas standards.

### Pour aller plus loin
- Raissi, Perdikaris, Karniadakis — *Physics-informed neural networks: A deep learning framework for solving forward and inverse problems involving nonlinear partial differential equations*, J. Comput. Phys. 378 (2019), 686–707.
- Karniadakis et al. — *Physics-informed machine learning*, Nature Reviews Physics 3 (2021), 422–440.
- Bibliothèques : [DeepXDE](https://deepxde.readthedocs.io), [Modulus (NVIDIA)](https://developer.nvidia.com/modulus), [SciML/NeuralPDE.jl](https://docs.sciml.ai/NeuralPDE/).
