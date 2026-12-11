---
title: "Poutres : fonctions de forme et assemblage d'un portique par éléments finis"
description: "Page interactive MICADO : fonctions de forme d'un élément barre, puis calcul complet d'un portique en poutres par la méthode des éléments finis (matrices élémentaires, assemblage, conditions aux limites, résolution)."
chapeau: "Deux exercices pour comprendre ce que fait un code de calcul : interpoler un déplacement avec les fonctions de forme d'une barre, puis dérouler à la main tout le calcul d'un portique en poutres, des matrices de rigidité élémentaires jusqu'à la déformée."
vue: "nb"
url: "/prototypes/portique-poutres/"
etiquette: "Support de formation · Bases de la simulation numérique"
labs_js: ["portique"]
classeur: "docs/portique-poutres-calcul.xlsx"
avertissement: "Vocation <b>strictement pédagogique</b> : modèle de poutres plan, en élasticité linéaire. Ne pas utiliser pour du dimensionnement réel."
credit: "Exercices tirés de la formation « Bases de la simulation numérique » (Xilab.tech), partagés dans le cadre de l'Atelier IA & Simulation numérique de MICADO."
---

## 1. Les fonctions de forme

Les **fonctions d'interpolation**, ou fonctions de forme, relient le déplacement d'un point quelconque situé à l'intérieur d'un élément aux déplacements de ses nœuds :

$$u(x) = \sum_{i=1}^{n} N_i(x)\,u_i$$

Prenons l'élément le plus simple : une barre à deux nœuds, de longueur $L$, dont on connaît les déplacements $u_1$ (en $x = 0$) et $u_2$ (en $x = L$). On cherche le déplacement d'un point $P$ situé entre les deux.

Avec deux nœuds, on ne peut déterminer qu'un polynôme de degré 1 : $u(x) = a + b\,x$. Les conditions aux deux nœuds fixent les deux coefficients :

- $u_1 = u(0) = a$ ;
- $u_2 = u(L) = a + b\,L$, d'où $b = \dfrac{u_2 - u_1}{L}$.

On obtient $u(x) = u_1 + \dfrac{u_2 - u_1}{L}\,x$, que l'on réécrit en regroupant les termes en $u_1$ et en $u_2$ :

$$u(x) = N_1(x)\,u_1 + N_2(x)\,u_2 \qquad\text{avec}\qquad N_1(x) = 1 - \frac{x}{L}, \quad N_2(x) = \frac{x}{L}$$

Au milieu de la barre, le déplacement interpolé est la moyenne des déplacements nodaux : $u(0{,}5\,L) = 0{,}5\,(u_1 + u_2)$. Par exemple, $u_1 = 0$ et $u_2 = 1$ donnent $u = 0{,}5$, tandis que $u_1 = -1$ et $u_2 = 1$ donnent $u = 0$.

{{< lab "fonctions-forme" >}}

## 2. La démarche : du local au global

Un calcul par éléments finis suit toujours les mêmes étapes (elles sont illustrées sur un cas complet dans [le calcul en 8 étapes](../processus-elements-finis/)) :

1. création et lecture du maillage (nœuds, éléments) ;
2. construction de la matrice de raideur de chaque élément, $[K_e]$ ;
3. assemblage de la matrice de raideur globale $[K]$ ;
4. construction du vecteur chargement $\{F\}$ ;
5. prise en compte des conditions aux limites (suppression des degrés de liberté bloqués) ;
6. résolution du système $[K]\,\{U\} = \{F\}$, c'est-à-dire recherche des déplacements aux nœuds : $\{U\} = [K]^{-1}\{F\}$ ;
7. calcul des quantités dérivées des déplacements : déformations, contraintes, efforts ;
8. écriture et analyse des résultats.

L'exercice qui suit déroule ces huit étapes sur une petite structure en poutres. Pour un premier exemple plus simple, à deux éléments seulement, voir l'exercice précédent : [la barre en traction](../barre-traction/).

## 3. L'exercice : un portique chargé en bout de traverse

Un poteau vertical de 3,5 m est tenu en pied (appui au sol) et en tête (fixation par étrier). Une traverse horizontale de 2,5 m part du milieu du poteau. Une jambe de force relie la tête du poteau à la traverse, à 1,75 m du poteau. Deux masses de 700 kg sont suspendues à la traverse, à 2,0 m et à 2,5 m du poteau.

{{< fig "img/portique-schema.png" "Le portique : 6 nœuds, 6 éléments poutre, deux charges de 700 kg" >}}

Le modèle comporte **6 nœuds** et **6 éléments poutre**. Dans le plan, chaque nœud porte 3 degrés de liberté : deux translations $u$ et $v$, et une rotation $\theta$. Il y a donc 18 degrés de liberté au total.

| Élément | Nœuds | Profilé | Longueur | Angle $\varphi$ |
|:---:|:---:|---|---:|---:|
| 1 | 1 → 2 | HEA (poteau) | 1,75 m | 90° |
| 2 | 2 → 3 | HEA (poteau) | 1,75 m | 90° |
| 3 | 3 → 4 | tube carré (jambe de force) | 2,475 m | −45° |
| 4 | 2 → 4 | HEA (traverse) | 1,75 m | 0° |
| 5 | 4 → 5 | HEA (traverse) | 0,25 m | 0° |
| 6 | 5 → 6 | HEA (traverse) | 0,50 m | 0° |

- **Matériau** : acier, $E = 210$ GPa.
- **Chargement** : chaque masse exerce une force verticale de $700 \times 9{,}81 = 6\,867$ N vers le bas, aux nœuds 5 et 6.
- **Conditions aux limites** : les nœuds 1 et 3 sont encastrés, leurs trois degrés de liberté sont bloqués.

### Sections et moments quadratiques

**Tube carré** de côté $C = 150$ mm et d'épaisseur $t = 10$ mm :

$$S = C^2 - (C - 2t)^2 \qquad\qquad I_{zz} = \frac{C^4 - (C - 2t)^4}{12}$$

**Profilé HEA** de largeur $L = 150$ mm, de hauteur $H = 150$ mm, d'âme $t_w = 8$ mm et de semelles $t_f = 10$ mm :

$$S = L\,H - (L - t_w)(H - 2\,t_f) \qquad\qquad I_{zz} = \frac{L\,H^3 - (L - t_w)(H - 2\,t_f)^3}{12}$$

On trouve $S = 5{,}60 \times 10^{-3}$ m² et $I_{zz} = 1{,}84 \times 10^{-5}$ m⁴ pour le tube carré, $S = 4{,}04 \times 10^{-3}$ m² et $I_{zz} = 1{,}62 \times 10^{-5}$ m⁴ pour le HEA.

## 4. La matrice de rigidité d'un élément poutre

Dans son repère local (axe $x$ porté par l'élément), un élément poutre plan à deux nœuds relie les six déplacements de ses extrémités $(u_1, v_1, \theta_1, u_2, v_2, \theta_2)$ aux efforts correspondants :

$$[k] = \begin{pmatrix}
k_1 & 0 & 0 & -k_1 & 0 & 0\\
0 & k_2 & k_3 & 0 & -k_2 & k_3\\
0 & k_3 & k_4 & 0 & -k_3 & k_5\\
-k_1 & 0 & 0 & k_1 & 0 & 0\\
0 & -k_2 & -k_3 & 0 & k_2 & -k_3\\
0 & k_3 & k_5 & 0 & -k_3 & k_4
\end{pmatrix}$$

avec cinq raideurs :

$$k_1 = \frac{E\,S}{L} \qquad k_2 = \frac{12\,E\,I}{L^3} \qquad k_3 = \frac{6\,E\,I}{L^2} \qquad k_4 = \frac{4\,E\,I}{L} \qquad k_5 = \frac{2\,E\,I}{L}$$

$k_1$ est la raideur en traction-compression (celle d'un ressort), les quatre autres décrivent la flexion.

Les éléments n'ont pas tous la même orientation. Avant de les assembler, on exprime chaque matrice dans le repère global en la faisant tourner de l'angle $\varphi$ de l'élément :

$$[K_e] = [T]^{\mathsf T}\,[k]\,[T] \qquad\text{avec}\qquad [T] = \begin{pmatrix} R & 0\\ 0 & R \end{pmatrix}, \quad R = \begin{pmatrix} \cos\varphi & \sin\varphi & 0\\ -\sin\varphi & \cos\varphi & 0\\ 0 & 0 & 1 \end{pmatrix}$$

## 5. Assemblage, conditions aux limites et résolution

La matrice globale $[K]$, de taille 18 × 18, s'obtient en additionnant chaque matrice élémentaire aux lignes et aux colonnes des degrés de liberté de ses deux nœuds. Un nœud partagé par plusieurs éléments, comme le nœud 2 ou le nœud 4, reçoit la somme de leurs raideurs.

Les nœuds 1 et 3 étant encastrés, on supprime leurs lignes et leurs colonnes. Il reste un système de 12 équations, dont les inconnues sont les déplacements des nœuds 2, 4, 5 et 6. Le vecteur chargement ne contient que deux termes non nuls : $-6\,867$ N sur $v_5$ et sur $v_6$.

Le laboratoire ci-dessous refait tout le calcul à chaque modification. Il s'ouvre en **mode exercice** : la solution est masquée et se dévoile étape par étape, pour chercher d'abord par soi-même. Décochez la case pour tout afficher.

{{< lab "portique" >}}

### Le même calcul dans Excel

Le classeur ci-dessous refait tout l'exercice avec des formules Excel, feuille par feuille : données et sections, matrices élémentaires (locale, de passage, globale), matrice de rigidité globale 18 × 18, matrice réduite et son inverse, déplacements, réactions, efforts et contraintes. Les cases jaunes sont les données : modifiez-les et tout le classeur se recalcule.

{{< telecharger "docs/portique-poutres-calcul.xlsx" "Télécharger le classeur Excel" "6 feuilles, calcul complet en formules" >}}

## 6. Ce qu'il faut retenir

- Les **fonctions de forme** donnent le déplacement en tout point d'un élément à partir des seuls déplacements de ses nœuds : les inconnues du calcul sont les valeurs nodales.
- La **matrice élémentaire** ne dépend que du matériau ($E$), de la section ($S$, $I$) et de la géométrie de l'élément ($L$, $\varphi$).
- L'**assemblage** additionne les raideurs des éléments qui partagent un nœud : c'est lui qui « connecte » la structure.
- Les **conditions aux limites** rendent le système inversible. Sans elles, la matrice est singulière : la structure peut se déplacer en bloc.
- Les déplacements sont le résultat premier du calcul. Les efforts et les contraintes s'en **déduisent** ensuite, élément par élément.
