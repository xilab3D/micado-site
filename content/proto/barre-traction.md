---
title: "Barre en traction : premier calcul par éléments finis"
description: "Page interactive MICADO : un barreau à deux tronçons en traction, modélisé par deux éléments barre. Matrices de rigidité élémentaires, assemblage, vecteurs des forces et des déplacements, résolution."
chapeau: "Le plus petit calcul par éléments finis que l'on puisse faire à la main : un barreau à deux tronçons, tiré par une force de 1 000 N, découpé en deux éléments. Cinq étapes suffisent pour trouver les déplacements."
vue: "nb"
url: "/prototypes/barre-traction/"
etiquette: "Support de formation · Bases de la simulation numérique"
labs_js: ["barre"]
avertissement: "Vocation <b>strictement pédagogique</b> : modèle de barres en élasticité linéaire. Ne pas utiliser pour du dimensionnement réel."
credit: "Exercice tiré de la formation « Bases de la simulation numérique » (Xilab.tech), partagé dans le cadre de l'Atelier IA & Simulation numérique de MICADO."
---

## 1. L'exercice

Un barreau en acier est formé de deux tronçons cylindriques de 50 mm de long, posés l'un sur l'autre. Sa base est fixée et une force de 1 000 N tire sur son sommet.

| | Section | Longueur | Module d'Young |
|---|---:|---:|---:|
| Tronçon du bas | $A_1 = 50$ mm² | $L_1 = 50$ mm | $E = 210\,000$ N/mm² |
| Tronçon du haut | $A_2 = 20$ mm² | $L_2 = 50$ mm | $E = 210\,000$ N/mm² |

On veut calculer les matrices de rigidité élémentaires, la matrice de rigidité globale et les déplacements. C'est la démarche présentée dans [le calcul en 8 étapes](../processus-elements-finis/), appliquée ici au modèle le plus simple possible.

**Du modèle continu au modèle discret.** On remplace le barreau par 3 nœuds reliés par 2 éléments barre : l'élément 1 entre les nœuds 1 et 2 (tronçon du bas), l'élément 2 entre les nœuds 2 et 3 (tronçon du haut). Chaque nœud ne peut se déplacer que le long de l'axe du barreau : il porte un seul degré de liberté, son déplacement $u$. Le modèle a donc 3 inconnues possibles, $u_1$, $u_2$ et $u_3$.

## 2. Les cinq étapes

### ① La matrice de rigidité de chaque élément

Un élément barre de section $A$, de longueur $L$ et de module $E$ se comporte comme un ressort de raideur $k = \dfrac{A\,E}{L}$. Sa matrice de rigidité relie les déplacements de ses deux nœuds aux forces à ses extrémités :

$$[K_e] = \begin{pmatrix} \dfrac{AE}{L} & -\dfrac{AE}{L}\\[2mm] -\dfrac{AE}{L} & \dfrac{AE}{L} \end{pmatrix} = k \begin{pmatrix} 1 & -1\\ -1 & 1 \end{pmatrix}$$

Ici, $k_1 = \dfrac{50 \times 210\,000}{50} = 210\,000$ N/mm et $k_2 = \dfrac{20 \times 210\,000}{50} = 84\,000$ N/mm.

### ② L'assemblage : $K = K_1 + K_2$

On range chaque matrice élémentaire dans une matrice 3 × 3, aux lignes et aux colonnes de ses deux nœuds, puis on additionne. Le nœud 2 appartient aux deux éléments : leurs raideurs s'y ajoutent.

$$[K] = \begin{pmatrix} k_1 & -k_1 & 0\\ -k_1 & k_1 + k_2 & -k_2\\ 0 & -k_2 & k_2 \end{pmatrix}$$

### ③ Le vecteur des forces

$$\{F\} = \begin{Bmatrix} F_1\\ F_2\\ F_3 \end{Bmatrix} = \begin{Bmatrix} R_1\\ 0\\ 1\,000 \end{Bmatrix}$$

Aucune force n'est appliquée au nœud 2. Au nœud 1, la force est la réaction de l'appui, $R_1$, que l'on ne connaît pas encore.

### ④ Le vecteur des déplacements

$$\{u\} = \begin{Bmatrix} u_1\\ u_2\\ u_3 \end{Bmatrix} = \begin{Bmatrix} 0\\ u_2\\ u_3 \end{Bmatrix}$$

La base est fixée : $u_1 = 0$. Les deux inconnues du problème sont $u_2$ et $u_3$.

### ⑤ La résolution : $\{F\} = [K]\,\{u\}$

Puisque $u_1 = 0$, la première colonne ne joue aucun rôle et la première équation ne sert qu'à calculer la réaction. On résout les deux équations restantes :

$$\begin{pmatrix} k_1 + k_2 & -k_2\\ -k_2 & k_2 \end{pmatrix} \begin{Bmatrix} u_2\\ u_3 \end{Bmatrix} = \begin{Bmatrix} 0\\ 1\,000 \end{Bmatrix}$$

On trouve $u_2 = \dfrac{1\,000}{k_1} = 0{,}0048$ mm et $u_3 = u_2 + \dfrac{1\,000}{k_2} = 0{,}0167$ mm. La première équation donne ensuite la réaction : $R_1 = -k_1\,u_2 = -1\,000$ N, qui équilibre bien la force appliquée.

## 3. À vous de jouer

{{< lab "barre-traction" >}}

## 4. Ce qu'il faut retenir

- Un élément barre est un **ressort** de raideur $AE/L$ : plus il est gros, court et rigide, moins il s'allonge.
- L'**assemblage** additionne les raideurs au nœud commun : c'est ainsi que les éléments sont reliés.
- À chaque nœud, on connaît **soit la force, soit le déplacement**. Les déplacements imposés (ici l'encastrement) réduisent le système à résoudre.
- Les déplacements sont le résultat du calcul. Les déformations, les contraintes et les réactions s'en **déduisent** ensuite.

La même démarche s'applique à une structure plus riche, avec des éléments poutre orientés dans le plan : c'est l'objet de l'exercice suivant, [le portique en poutres](../portique-poutres/).
