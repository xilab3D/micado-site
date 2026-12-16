"""Transforme chaque notebook de notebooks/ en page du site (content/notebooks/<slug>.md).

Les réglages de chaque page (titre, laboratoires interactifs, sorties à masquer) sont dans
data/notebooks.json. Le script :
  - copie le notebook dans static/notebooks/ (bouton « Télécharger .ipynb ») ;
  - extrait les figures dans static/notebooks/<slug>/ ;
  - écrit le texte (Markdown + formules LaTeX), le code repliable, les sorties et les
    emplacements des laboratoires interactifs ({{< lab "nom" >}}).

    python3 scripts/notebooks_vers_pages.py
"""
import base64, html, json, pathlib, re, shutil

RACINE = pathlib.Path(__file__).resolve().parent.parent
CONF = json.load(open(RACINE / "data" / "notebooks.json"))
ANSI = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")


def nettoie_texte(t):
    t = ANSI.sub("", t).replace("\r", "")
    return t.strip("\n")


def intro(md):
    """Retire le titre H1 et l'encart « À propos » (repris dans l'en-tête de page)."""
    lignes = md.split("\n")
    out, dans_apropos = [], False
    for l in lignes:
        if re.match(r"#{1,3} ", l) and not out:
            continue
        if l.startswith(">") and ("propos de ce notebook" in l or dans_apropos):
            dans_apropos = True
            continue
        if dans_apropos and l.strip() == "":
            dans_apropos = False
            continue
        out.append(l)
    return "\n".join(out).strip("\n")


def bloc_code(src):
    src = src.strip("\n")
    if not src:
        return ""
    return f'<details class="nb-code"><summary>Voir le code Python</summary>\n\n```python\n{src}\n```\n\n</details>\n'


# Tous les notebooks sont proposés au téléchargement, même ceux qui ont une page écrite à la main.
(RACINE / "static" / "notebooks").mkdir(exist_ok=True)
for p in (RACINE / "notebooks").glob("*.ipynb"):
    shutil.copy(p, RACINE / "static" / "notebooks" / p.name)

for slug, c in CONF.items():
    src = RACINE / "notebooks" / f"{slug}.ipynb"
    nb = json.load(open(src))
    static = RACINE / "static" / "notebooks"
    figs = static / slug
    shutil.rmtree(figs, ignore_errors=True)
    figs.mkdir(parents=True)

    labs = {int(k): v for k, v in c.get("labs", {}).items()}
    masquer = set(c.get("masquer_sorties", []))
    masquer_texte = set(c.get("masquer_texte", []))
    morceaux, nfig = [], 0
    # niveaux de titres : le plus haut niveau rencontré (hors titre du notebook) devient un H2
    niveaux = [len(m.group(1)) for i, cell in enumerate(nb["cells"]) if cell["cell_type"] == "markdown"
               for m in re.finditer(r"^(#{1,6}) ", intro("".join(cell["source"])) if i == 0 else "".join(cell["source"]), re.M)]
    decal = (min(niveaux) - 2) if niveaux else 0
    titres = lambda t: re.sub(r"^(#{1,6}) ", lambda m: "#" * max(2, len(m.group(1)) - decal) + " ", t, flags=re.M) if decal else t
    for i, cell in enumerate(nb["cells"]):
        s = "".join(cell["source"])
        if cell["cell_type"] == "markdown":
            morceaux.append(titres(intro(s) if i == 0 else s.strip("\n")))
        elif cell["cell_type"] == "code":
            if i not in c.get("masquer_code", []):
                morceaux.append(bloc_code(s))
            for o in cell.get("outputs", []):
                d = o.get("data", {})
                if "image/png" in d and i not in masquer:
                    nfig += 1
                    nom = f"fig-{i:02d}-{nfig}.png"
                    (figs / nom).write_bytes(base64.b64decode(d["image/png"]))
                    morceaux.append(f'{{{{< fig "notebooks/{slug}/{nom}" >}}}}\n')
                elif o.get("output_type") == "stream" and i not in masquer_texte:
                    t = nettoie_texte("".join(o["text"]))
                    if t and "━" not in t:  # barres de progression pip
                        morceaux.append(f'<pre class="nb-out">{html.escape(t)}</pre>\n')
        if i in labs:
            for lab in labs[i] if isinstance(labs[i], list) else [labs[i]]:
                morceaux.append(f'{{{{< lab "{lab}" >}}}}\n')

    front = {
        "title": c["titre"],
        "description": c["description"],
        "vue": "nb",
        "url": f"/prototypes/{slug}/",
        "notebook": f"notebooks/{slug}.ipynb",
        "labs_js": c.get("labs_js", []),
        "dependances": c.get("dependances", ""),
    }
    entete = "---\n" + "\n".join(f"{k}: {json.dumps(v, ensure_ascii=False)}" for k, v in front.items()) + "\n---\n\n"
    (RACINE / "content" / "notebooks").mkdir(exist_ok=True)
    (RACINE / "content" / "notebooks" / f"{slug}.md").write_text(entete + "\n\n".join(m for m in morceaux if m) + "\n")
    print(f"{slug} : {nfig} figures, {sum(len(v) if isinstance(v, list) else 1 for v in labs.values())} labs")
