# afmicado.fr, nouveau site (Hugo)

Reconstruction du site de l'Association Française MICADO (auparavant sur Wix), avec la même technique que xilab.tech : Hugo 0.157 (extended), sans thème, publié sur GitHub Pages.
Tant que `essai = true` dans `hugo.toml`, le site n'est pas indexé (`noindex` et `robots.txt`).

## Voir le site en local

```bash
hugo server
```

puis ouvrir l'adresse affichée.

## Où modifier quoi

| Contenu | Fichier |
|---|---|
| Ateliers | `data/ateliers.json` |
| Prototypes | `data/prototypes.json` |
| Forfaits (prix, avantages) | `data/forfaits.json` |
| Évènements (les dates passées disparaissent seules) | `data/evenements.json` |
| Services | `data/services.json` |
| Sponsors 50 ans, clients, experts | `data/partenaires.json` |
| Textes des pages | `layouts/partials/views/*.html` |
| Titres, descriptions et adresses des pages | `content/*.md` |
| Coordonnées, lien HelloAsso, clé du formulaire | `hugo.toml` |
| Styles (couleurs de la charte en tête de fichier) | `static/css/site.css` |
| Images | `static/img` |

## Publication

Chaque push sur `main` déclenche `.github/workflows/hugo.yml`, qui construit le site et le publie sur GitHub Pages
(*Settings → Pages → Source : GitHub Actions*). Le fichier `static/CNAME` porte le domaine `www.afmicado.fr`.

Pour la mise en production : passer `essai = false` dans `hugo.toml`, puis faire pointer le DNS de afmicado.fr vers GitHub Pages.
