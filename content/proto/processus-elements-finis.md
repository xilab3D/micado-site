---
title: "Du maillage aux résultats : un calcul par éléments finis en 8 étapes"
description: "Page interactive MICADO : les 8 étapes d'un calcul par éléments finis suivies sur un seul cas, une plaque encastrée. Maillage, matrice élémentaire, assemblage, chargement, conditions aux limites, résolution, contraintes, analyse."
chapeau: "Que fait vraiment un code de calcul entre le moment où l'on clique sur « Calculer » et celui où la pièce s'affiche en couleurs ? Cette page déroule les 8 étapes sur un seul cas, une plaque encastrée, en montrant à chaque fois la structure et le système d'équations qui se construit."
vue: "nb"
url: "/prototypes/processus-elements-finis/"
etiquette: "Support de formation · Bases de la simulation numérique"
labs_js: ["processus"]
avertissement: "Vocation <b>strictement pédagogique</b> : plaque en contraintes planes, éléments quadrangles à 4 nœuds, élasticité linéaire. Ne pas utiliser pour du dimensionnement réel."
credit: "Support tiré de la formation « Bases de la simulation numérique » (Xilab.tech), partagé dans le cadre de l'Atelier IA & Simulation numérique de MICADO."
---

## 1. L'approche : global, local, global

Une structure est trop compliquée pour être calculée d'un bloc. La méthode des éléments finis la découpe en petits morceaux simples, les **éléments**, reliés entre eux par des **nœuds**. Le calcul fait alors un aller-retour :

- **du global au local** : on isole chaque élément et on écrit sa matrice de rigidité, qui relie les déplacements de ses nœuds aux forces à ses nœuds, $[K_e]\,\{u_e\} = \{F_e\}$ ;
- **du local au global** : on assemble toutes ces matrices en une seule, la matrice de rigidité de la structure, $[K]\,\{U\} = \{F\}$.

Résoudre le système, c'est chercher les déplacements de tous les nœuds :

$$\{U\} = [K]^{-1}\,\{F\}$$

## 2. Les 8 étapes d'un calcul

1. Création et lecture du maillage.
2. Construction de la matrice de raideur de chaque élément, $[K_e]\,\{u_e\} = \{F_e\}$.
3. Assemblage de la matrice globale $[K]$.
4. Construction du vecteur chargement $\{F\}$.
5. Prise en compte des conditions aux limites (suppression des degrés de liberté bloqués).
6. Résolution du système $[K]\,\{U\} = \{F\}$.
7. Calcul des quantités dérivées de $\{U\}$ : les déformations $\{\varepsilon_e\}$ et les contraintes $\{\sigma_e\}$.
8. Écriture et analyse des résultats.

## 3. Les 8 étapes sur un cas

Le cas : une plaque d'acier de 200 mm de long, 50 mm de haut et 10 mm d'épaisseur, encastrée à gauche et chargée vers le bas. Elle est maillée en éléments quadrangles à 4 nœuds. Cliquez sur les étapes, dans l'ordre, et modifiez le maillage ou le chargement quand vous le souhaitez : tout est recalculé.

{{< lab "processus" >}}

## 4. Ce qu'il faut retenir

- Le maillage fixe le **nombre d'inconnues** : deux déplacements par nœud dans le plan, trois dans l'espace.
- La matrice d'un élément est **petite et simple**. Toute la richesse du calcul vient de l'assemblage.
- La matrice globale est **creuse** : chaque nœud n'est relié qu'à ses voisins. C'est ce qui permet de résoudre des modèles de plusieurs millions d'inconnues.
- Sans **conditions aux limites**, il n'y a pas de solution : la structure flotterait.
- Les **déplacements** sont le résultat premier. Les contraintes en sont déduites, avec une précision moindre.
- Un résultat se **vérifie** : équilibre, ordre de grandeur, sensibilité au maillage.

Pour refaire ces étapes à la main, avec toutes les valeurs, deux exercices suivent : [la barre en traction](../barre-traction/), puis [le portique en poutres](../portique-poutres/).
