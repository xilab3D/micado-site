# afmicado.fr, nouveau site (Hugo)

Reconstruction du site de l'Association Française MICADO (auparavant sur Wix), avec la même technique que xilab.tech : Hugo 0.157 (extended), sans thème, publié sur GitHub Pages.
Tant que `essai = true` dans `hugo.toml`, le site n'est pas indexé (`noindex` et `robots.txt`).

## Voir le site en local

```bash
hugo server
```

puis ouvrir l'adresse affichée (http://localhost:1313/micado-site/ tant que le site est publié sans nom de domaine).

## Où modifier quoi

| Contenu | Fichier |
|---|---|
| Ateliers | `data/ateliers.json` |
| Fiches prototypes (titre, vignette, liens) | `data/prototypes.json` |
| Forfaits (prix, avantages) | `data/forfaits.json` |
| Évènements (les dates passées disparaissent seules) | `data/evenements.json` |
| Services | `data/services.json` |
| Formations (page et fiches PDF) | `data/formations.json`, puis `python3 scripts/fiches_formation.py` pour refaire les PDF |
| Sponsors 50 ans, clients, experts | `data/partenaires.json` |
| Textes des pages | `layouts/partials/views/*.html` |
| Titres, descriptions et adresses des pages | `content/*.md` |
| Pages prototypes rédigées (étude cornière, veille PINNs…) | `content/proto/*.md` |
| Coordonnées, lien HelloAsso, clé du formulaire | `hugo.toml` |
| Styles (couleurs de la charte en tête de fichier) | `static/css/site.css` |
| Images, PDF | `static/img`, `static/docs` |

## Notebooks interactifs

Les notebooks sources sont dans `notebooks/`. Chaque notebook devient une page du site, avec ses formules,
son code repliable, ses figures et des encadrés interactifs écrits en JavaScript (`static/js/labs/`).

```bash
python3 scripts/corriger_notebooks.py --executer   # corrige les notebooks et régénère leurs figures
python3 scripts/notebooks_vers_pages.py            # écrit content/notebooks/*.md et static/notebooks/
python3 scripts/vignettes.py                       # vignettes des fiches prototypes
```

Les réglages de chaque page (titre, emplacement des encadrés interactifs, sorties masquées) sont dans
`data/notebooks.json`. Ne pas modifier `content/notebooks/*.md` à la main : ces fichiers sont régénérés.

## Prototypes de formation (réservés aux abonnés)

Les trois supports de formation s'ouvrent avec un code d'accès. Leurs sources en clair et le code (`prive/codes.json`)
sont dans `prive/`, **jamais envoyé sur GitHub** : ce dossier n'existe que sur le poste, à sauvegarder à part.
Le site ne publie que `static/acces/formation.json`, chiffré.

```bash
python3 scripts/chiffrer_formation.py                  # après une modification dans prive/ ou dans les gabarits
python3 scripts/chiffrer_formation.py --nouveau-code   # chaque année : nouveau code, l'ancien ne fonctionne plus
python3 scripts/chiffrer_formation.py --provisoire 2027-01-31   # code provisoire en plus, valable jusqu'à cette date incluse
```

Le classeur Excel du portique se régénère avec `prive/scripts/classeur_portique.py` puis `classeur_valeurs.py`.

## Publication

Chaque push sur `main` déclenche `.github/workflows/hugo.yml`, qui construit le site et le publie sur GitHub Pages
(*Settings → Pages → Source : GitHub Actions*). Adresse provisoire : https://xilab3d.github.io/micado-site/

Le jour du rattachement au nom de domaine : mettre `baseURL = "https://www.afmicado.fr/"` dans `hugo.toml`,
recréer `static/CNAME` avec `www.afmicado.fr`, passer `essai = false` (retire le `noindex`), puis faire pointer le DNS
vers GitHub Pages.
