---
title: "Études de maillage et extrapolation de Richardson"
description: "Notebook interactif MICADO : convergence de maillage, ordre apparent, extrapolation de Richardson et indice de convergence (GCI)."
vue: "nb"
url: "/prototypes/convergence-richardson/"
notebook: "notebooks/convergence-richardson.ipynb"
labs_js: ["richardson"]
dependances: ""
---

## L'optimisation de maillage

La qualité des résultats provenant de la méthode des éléments finis dépend grandement du maillage. En effet, la qualité des éléments du maillage est un critère déterminant pour la précision et la stabilité du calcul. La taille et la forme des éléments vont jouer sur cette qualité.

Ainsi, plus le maillage sera fin, plus les résultats s'approcheront de la réalité. Cependant, un maillage très fin créerait un calcul très coûteux en temps et en argent et il n’est donc pas recommandé de procéder ainsi. D'autant plus qu'il n'est pas nécessaire d'avoir un maillage extrêmement fin pour obtenir des résultats cohérents. La première chose à faire avant de mailler est donc de déterminer l'objectif du calcul. En effet, lors d'une étape de prédimensionnement, on préfèrera par exemple des résultats rapides (quelques minutes de calcul) mais tout de même proches de la réalité plutôt que de longs calculs précis (plusieurs heures).

**Un bon maillage n'est donc pas un maillage extrêmement fin mais un maillage optimisé, propre et adapté à la situation.**

Pour optimiser son maillage, il existe différentes méthodes, dont notamment le raffinement local sur les zones « sensibles » : modifications de géométrie, gradients importants, etc.

Cependant, dans ce notebook, nous étudierons une autre méthode : la convergence de maillage. Celle-ci permet d'obtenir une taille de maille globale optimisée en déterminant à partir de quelle taille de maillage les résultats cessent de varier de façon significative (zone de convergence). Afin de réaliser cette convergence, d'estimer la valeur exacte et la zone de convergence, le procédé d'extrapolation de Richardson est proposé [1, 2, 4, 5].

## Extrapolation de Richardson

L'extrapolation de Richardson repose sur plusieurs hypothèses, à vérifier avant d'en exploiter les résultats [3, 4, 5] :

- les calculs sont dans le **régime asymptotique** de convergence : l'erreur de discrétisation est dominée par son premier terme, en $h^p$, et diminue régulièrement quand on raffine ;
- les maillages sont raffinés de manière **systématique** : même type d'éléments, qualité comparable, et facteur de raffinement appliqué à tout le domaine (pas seulement localement) ;
- la convergence est **monotone** : les écarts $V_3 - V_2$ et $V_2 - V_1$ sont de même signe (sinon la convergence est oscillante et la formule simple de l'ordre apparent ne s'applique plus) ;
- la solution est suffisamment **régulière** : la variable d'intérêt n'est pas relevée sur une singularité (angle rentrant vif, charge ponctuelle), où la contrainte ne converge pas ;
- les autres erreurs numériques (convergence itérative du solveur, erreurs d'arrondi) sont **négligeables** devant l'erreur de discrétisation ;
- le facteur de raffinement est suffisant ($r > 1{,}3$) pour que les écarts entre maillages se distinguent du bruit numérique.

Les bibliothèques utilisées dans ce code pour réaliser l'extrapolation de Richardson sont :

<details class="nb-code"><summary>Voir le code Python</summary>

```python
import numpy as np
import matplotlib.pyplot as plt
```

</details>


Afin de réaliser une convergence de maillage, il faut lancer au moins trois calculs avec trois tailles de mailles différentes. Dans ce code, le premier maillage est considéré comme le plus fin, le second est modéré et le troisième est grossier. Les tailles représentatives des cellules du modèle seront définies telles que $h_1 < h_2 < h_3$. Cette taille représentative se définit par l'équation suivante :

$$h = \left(\frac{1}{N}\sum_{i=1}^{N} \Delta V_i\right)^{1/d} \simeq \left(\frac{V}{N}\right)^{1/d}$$

où $N$ correspond au nombre de cellules, $\Delta V_i$ au volume de la cellule $i$, $V$ au volume de la pièce étudiée et $d$ à la **dimension du modèle** : $d = 3$ pour un maillage tridimensionnel (exposant $1/3$) et $d = 2$ pour un maillage bidimensionnel (exposant $1/2$, $\Delta V_i$ étant alors l'aire de la cellule) [4].

Cependant, si le premier maillage est déterminé arbitrairement, les deux autres respectent un facteur de raffinement $r$, qu'il est recommandé de prendre supérieur à 1,3 [3, 4].

$$r = \frac{h_2}{h_1} = \frac{h_3}{h_2}$$

(Le code suivant se place dans le cas où il n'y a pas de raffinement local et où on peut supposer que la taille représentative des cellules est celle choisie en entrée. $h$ est donc connu, mais dans le cas contraire il faudrait calculer $h$ à l'aide de l'équation précédente.)

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Données à modifier pour le calcul :

r = 1.5   # facteur de raffinement choisi
h1 = 2    # taille de maille choisie arbitrairement pour le maillage fin
```

</details>


À partir du facteur de raffinement et de la taille des cellules du maillage fin, on détermine les deux autres maillages à tester pour notre extrapolation :

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Calcul des autres tailles à prendre :
h2 = h1*r
h3 = h2*r

print(h2, h3)
```

</details>


<pre class="nb-out">3.0 4.5</pre>


Après avoir réalisé les trois calculs, les résultats de la variable d'intérêt sont récupérés pour réaliser l'extrapolation. On note $V_1$, $V_2$ et $V_3$ les valeurs obtenues respectivement sur les maillages fin, modéré et grossier.
Dans cet exemple, la variable d'intérêt pourrait correspondre à la contrainte de Von Mises maximale calculée.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Résultats obtenus pour les trois tailles de maillage
V1 = 785   # MPa, maillage fin
V2 = 780   # MPa, maillage modéré
V3 = 772   # MPa, maillage grossier
```

</details>


À partir de ces résultats, il est possible d'estimer l'**ordre apparent** (ou ordre observé) $p$ de la convergence [4] :

$$p = \frac{1}{\ln(r_{21})} \left\lvert\, \ln\left\lvert\frac{V_3-V_2}{V_2-V_1}\right\rvert + \ln\left(\frac{r_{21}^p-s}{r_{32}^p-s}\right) \right\rvert, \qquad s = \operatorname{sgn}\left(\frac{V_3-V_2}{V_2-V_1}\right)$$

Le facteur de raffinement étant ici identique ($r = r_{21} = r_{32}$), l'expression se simplifie :

$$p = \frac{1}{\ln(r)} \left\lvert\, \ln\left(\frac{V_3-V_2}{V_2-V_1}\right) \right\rvert$$

L'**extrapolation de Richardson** donne alors une estimation $\tilde{V}$ de la variable d'intérêt pour un maillage infiniment fin ($h \to 0$). Elle s'écrit comme la valeur du maillage fin, corrigée de l'écart entre les deux maillages les plus fins :

$$\tilde{V}_{21} = V_1 + \frac{V_1 - V_2}{r^p - 1}$$

(forme strictement équivalente à $\tilde{V}_{21} = \dfrac{r^p\,V_1 - V_2}{r^p - 1}$).

On peut calculer la même estimation à partir des maillages modéré et grossier : $\tilde{V}_{32} = V_2 + \dfrac{V_2 - V_3}{r^p - 1}$.

Pour que la méthode soit valide, l'ordre apparent doit être proche de l'ordre théorique du schéma numérique, soit 1 (calcul du premier ordre) ou 2 (calcul du second ordre). Le contraire indiquerait que le régime asymptotique n'est pas encore atteint, donc qu'il faudrait encore affiner le maillage.

Enfin, le calcul des erreurs relatives entre les trois maillages, ainsi que celui de l'erreur relative entre le maillage fin et la valeur extrapolée, permettent aussi d'obtenir des informations sur la taille de maillage à privilégier.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Écarts entre maillages successifs :
eps_32 = V3 - V2
eps_21 = V2 - V1

if eps_32/eps_21 <= 0:
    print("Attention : convergence oscillante ou non monotone, l'extrapolation de Richardson ne s'applique pas telle quelle.")

# Ordre apparent (observé) p :
p = abs(np.log(abs(eps_32/eps_21)))/np.log(r)

# Extrapolation de Richardson de la variable d'intérêt :
Vext_21 = V1 + (V1 - V2)/(r**p - 1)   # à partir des maillages fin et modéré
Vext_32 = V2 + (V2 - V3)/(r**p - 1)   # à partir des maillages modéré et grossier

# Erreurs relatives :
e_21 = abs((V1-V2)/V1)
e_32 = abs((V2-V3)/V2)

e_V21 = abs((Vext_21-V1)/Vext_21)
e_V32 = abs((Vext_32-V2)/Vext_32)

print(f"Ordre apparent p = {p:.3f}")
print(f"Erreur relative entre les maillages fin et modéré      : {e_21:.3%}")
print(f"Erreur relative entre les maillages modéré et grossier : {e_32:.3%}")
print(f"Valeur extrapolée à partir des maillages fin et modéré      : {Vext_21:.1f} MPa")
print(f"Valeur extrapolée à partir des maillages modéré et grossier : {Vext_32:.1f} MPa")
print(f"Erreur relative entre la valeur extrapolée et le maillage fin : {e_V21:.3%}")
```

</details>


<pre class="nb-out">Ordre apparent p = 1.159
Erreur relative entre les maillages fin et modéré      : 0.637%
Erreur relative entre les maillages modéré et grossier : 1.026%
Valeur extrapolée à partir des maillages fin et modéré      : 793.3 MPa
Valeur extrapolée à partir des maillages modéré et grossier : 793.3 MPa
Erreur relative entre la valeur extrapolée et le maillage fin : 1.050%</pre>


Dans cet exemple, on obtient un ordre apparent $p \approx 1{,}16$, proche de 1 (calcul du premier ordre), ce qui est cohérent avec une zone de convergence atteinte. Autrement dit, il ne sera pas nécessaire d'affiner davantage pour que les résultats de notre extrapolation soient interprétables. L'écart à l'ordre théorique (16 %) dépasse toutefois les 10 % généralement admis [5] : on en tiendra compte plus bas, dans le choix du facteur de sécurité du GCI.

De plus, la différence entre $e_{32}$ et $e_{21}$ est présente mais faible. Cela confirme la zone de convergence mais peut montrer l'intérêt d'utiliser un maillage plus raffiné que le troisième utilisé dans cette étude.

**Remarque** : avec trois maillages et un facteur de raffinement constant, $\tilde{V}_{32}$ est égale à $\tilde{V}_{21}$ par construction ($p$ est précisément l'exposant qui rend les deux estimations identiques). Cette égalité ne constitue donc pas une vérification : la vraie vérification est la proximité de $p$ avec l'ordre théorique, ou le recours à un quatrième maillage.

Pour mieux visualiser, il peut être intéressant de tracer le graphe.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Graphe de la variable d'intérêt en fonction de la finesse du maillage (1/h)

plt.figure(figsize=(18, 6))

# Tracé des points obtenus
V = np.array([V1, V2, V3])
inv_h = 1/np.array([h1, h2, h3])
plt.plot(inv_h, V, '-o', color="g", label='Valeurs obtenues')

# Tracé des valeurs extrapolées
plt.plot(inv_h, [Vext_32]*3, color="r", label='Extrapolation à partir des maillages modéré et grossier')
plt.plot(inv_h, [Vext_21]*3, '--', color="b", label='Extrapolation à partir des maillages fin et modéré')

# Paramètres du graphe
plt.title("Extrapolation de Richardson sur le maximum des contraintes de Von Mises de la pièce")
plt.grid()
plt.legend()
plt.xlabel("1/h (mm$^{-1}$)")
plt.ylabel("Von Mises (MPa)")
plt.show()
```

</details>


{{< lab "richardson" >}}


Enfin, une dernière manière d'estimer l'erreur est l'**indice de convergence de maillage** (GCI, *Grid Convergence Index*) proposé par Roache [3]. Le GCI est l'écart entre l'estimation de l'extrapolation de Richardson $\tilde{V}$ et la valeur $V_i$ obtenue sur un maillage, multiplié par un facteur de sécurité $F_s$ :

$$GCI_i = F_s \,\lvert \tilde{V} - V_i \rvert$$

Il s'interprète comme une bande d'incertitude numérique autour de $V_i$ ; on l'exprime souvent en valeur relative, $GCI_i / \lvert V_i \rvert$. Pour le maillage fin ($i = 1$) et le maillage modéré ($i = 2$), avec un facteur de raffinement constant, cela donne :

$$GCI_1 = F_s\,\frac{\lvert V_1 - V_2 \rvert}{r^p - 1}, \qquad GCI_2 = F_s\,\frac{\lvert V_2 - V_3 \rvert}{r^p - 1}$$

Le facteur de sécurité dépend de la confiance que l'on peut accorder à l'ordre observé [5] :

- si l'ordre observé $p$ est proche de l'ordre théorique $p_f$ du schéma (1 pour un calcul du premier ordre, 2 pour un calcul du second ordre), à 10 % près, on prend $F_s = 1{,}25$ et $p = p_f$ ;
- sinon, on prend $F_s = 3$ et l'ordre utilisé dans la formule est borné entre 0,5 et $p_f$ : $p = \min(\max(0{,}5 \,;\, p) \,;\, p_f)$.

Le GCI est un indicateur du niveau de convergence du maillage : plus il est faible, plus la valeur calculée est proche de la valeur asymptotique.

<details class="nb-code"><summary>Voir le code Python</summary>

```python
# Ordre théorique (formel) du schéma numérique : 1 (premier ordre) ou 2 (second ordre)
p_f = 1

# Facteur de sécurité selon la proximité entre l'ordre observé et l'ordre théorique [5]
if abs(p - p_f)/p_f <= 0.10:
    Fs, p_gci = 1.25, p_f
else:
    Fs, p_gci = 3.0, min(max(0.5, p), p_f)

# Indices de convergence, en valeur absolue (unité de V) :
GCI_1 = Fs*abs(V1 - V2)/(r**p_gci - 1)   # maillage fin
GCI_2 = Fs*abs(V2 - V3)/(r**p_gci - 1)   # maillage modéré

print(f"Ordre observé p = {p:.2f}, ordre théorique p_f = {p_f} : Fs = {Fs}, ordre retenu = {p_gci:.2f}")
print(f"GCI du maillage fin    : {GCI_1:.1f} MPa, soit {GCI_1/abs(V1):.2%} de V1")
print(f"GCI du maillage modéré : {GCI_2:.1f} MPa, soit {GCI_2/abs(V2):.2%} de V2")

# Graphe de l'indice de convergence (valeurs relatives) :
categories = ['GCI maillage modéré', 'GCI maillage fin']
GCI = np.array([GCI_2/abs(V2)*100, GCI_1/abs(V1)*100])
plt.bar(categories, GCI, width=0.5, color='purple')
plt.plot(categories, [5, 5], '--', color="r", label='Qualité acceptable')
plt.plot(categories, [3, 3], '--', color="orange", label='Bonne qualité')
plt.plot(categories, [1, 1], '--', color="g", label='Qualité excellente')
plt.title("Indice de convergence")
plt.ylabel("GCI (%)")
plt.legend(loc='upper right')
plt.show()
```

</details>


<pre class="nb-out">Ordre observé p = 1.16, ordre théorique p_f = 1 : Fs = 3.0, ordre retenu = 1.00
GCI du maillage fin    : 30.0 MPa, soit 3.82% de V1
GCI du maillage modéré : 48.0 MPa, soit 6.15% de V2</pre>


## Bibliographie

[1] Phillips, T. S., & Roy, C. J. (2014). Richardson extrapolation-based discretization uncertainty estimation for computational fluid dynamics. *Journal of Fluids Engineering*, 136(12), 121401.

[2] Meana-Fernández, A., Fernández Oro, J. M., Argüelles Díaz, K. M., Galdo-Vega, M., & Velarde-Suárez, S. (2019). Application of Richardson extrapolation method to the CFD simulation of vertical-axis wind turbines and analysis of the flow field. *Engineering Applications of Computational Fluid Mechanics*, 13(1), 359–376. https://doi.org/10.1080/19942060.2019.1596160

[3] Roache, P. J. (1998). *Verification and Validation in Computational Science and Engineering*. Hermosa Publishers.

[4] Celik, I. B., Ghia, U., Roache, P. J., Freitas, C. J., Coleman, H., & Raad, P. E. (2008). Procedure for estimation and reporting of uncertainty due to discretization in CFD applications. *Journal of Fluids Engineering*, 130(7), 078001. https://doi.org/10.1115/1.2960953

[5] Oberkampf, W. L., & Roy, C. J. (2010). *Verification and Validation in Scientific Computing*. Cambridge University Press, Cambridge.
