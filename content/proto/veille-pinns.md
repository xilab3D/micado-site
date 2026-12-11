---
title: "Tout comprendre sur les PINNs : bibliographie et écosystème logiciel"
description: "Note de veille MICADO sur les Physics-Informed Neural Networks : bibliographie scientifique par thème, écosystème logiciel et remarques complémentaires de l'Atelier IA."
chapeau: "Note technique de veille à destination des membres et partenaires de MICADO : une bibliographie scientifique organisée par thème et un recensement de l'écosystème logiciel des Physics-Informed Neural Networks (PINNs), suivis des remarques complémentaires de l'Atelier IA."
vue: "nb"
url: "/prototypes/veille-pinns/"
etiquette: "Note de veille · Atelier IA & Simulation numérique"
pdf: "docs/note-technique-pinns.pdf"
avertissement: false
---

## La note

La note compile deux éléments de veille sur les PINNs :

- une **bibliographie scientifique** organisée par thème : cadre conceptuel, papiers fondateurs, revues de littérature, opérateurs neuronaux, modes critiques, applications par domaine ;
- un **recensement de l'écosystème logiciel** : frameworks open source académiques, opérateurs neuronaux, outils émergents (2023-2025), intégrations dans les outils de CAE, plateformes et acteurs français, avec un tableau de synthèse et des points de vigilance.

Version 2.0, mai 2026 (20 pages). Les références et les liens ont été contrôlés à la date de compilation.

{{< pdf "docs/note-technique-pinns.pdf" "Note technique PINNs, AF MICADO" >}}

## Remarques complémentaires de l'Atelier IA

*Compléments apportés par les membres de l'atelier à la relecture de la note.*

### Des travaux précurseurs dès 1994

L'idée d'approcher la solution d'une équation aux dérivées partielles par un réseau de neurones est bien antérieure au terme « PINN » :

- Dissanayake, M. W. M. G., & Phan-Thien, N. (1994). Neural-network-based approximations for solving partial differential equations. *Communications in Numerical Methods in Engineering*, 10(3), 195–201.

### Une famille plus large que les PINNs

Les PINNs font partie des réseaux de neurones informés par un modèle analytique (*Analytical Model-Informed Neural Networks*), parmi lesquels on distingue :

- les ***Geometry-Informed Neural Networks***, qui tiennent compte de la structure des données d'entrée, de leurs symétries et de leurs espaces natifs ;
- les ***Physics-Informed Neural Networks***, qui injectent le modèle physique dans le réseau de neurones, au moyen de contraintes dures ou souples ;
- les ***Thermodynamics-Informed Neural Networks***, qui combinent des données hybrides avec les principes de conservation de l'énergie et de production d'entropie.

### Pour aller plus loin : le laboratoire Sinclair

Voir les [publications du laboratoire Sinclair](https://sinclair-lab.com/publications.html). Au sujet, entre autres, des PINNs chez Thales, le contact est Frédéric Barbaresco, directeur technique à Thales Research and Technology.

### Précisions sur les outils industriels

- PhysicsAI (Siemens / Altair) et SimAI (Synopsys / Ansys) ne sont pas des PINNs. Sauf erreur, la solution de Luminary non plus.
- PhysicsX, au Royaume-Uni, est aussi un concurrent de ces trois outils.
