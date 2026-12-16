"""Corrige les notebooks de notebooks/ (en place) puis, avec --executer, relance ceux qui
n'utilisent que numpy / matplotlib / scipy pour régénérer leurs figures.

    python3 scripts/corriger_notebooks.py [--executer]
"""
import json, re, sys, tempfile, pathlib

ICI = pathlib.Path(__file__).resolve().parent.parent / "notebooks"
MAGIC_OK = ("%matplotlib", "%pip", "%env", "%time", "%timeit", "%load_ext")
# Notebooks qui ont besoin de torch / deepxde : on garde leurs sorties d'origine.
NON_EXECUTES = {"pinn-chaleur-1d", "deepxde-dataset"}


def corriger(nb):
    for c in nb["cells"]:
        s = "".join(c["source"])
        s = s.replace("www.afmicado.com", "www.afmicado.fr")
        s = s.replace("travail collecif", "travail collectif")
        if c["cell_type"] == "code":
            lignes = []
            for l in s.split("\n"):
                t = l.lstrip()
                # une ligne « %texte » n'est pas une commande magique : on la passe en commentaire
                if t.startswith("%") and not t.startswith(MAGIC_OK):
                    l = l[: len(l) - len(t)] + "# " + t[1:].strip()
                lignes.append(l)
            s = "\n".join(lignes)
        c["source"] = s.splitlines(keepends=True)
    return nb


def executer(path):
    import nbformat
    from nbclient import NotebookClient
    nb = nbformat.read(path, as_version=4)
    with tempfile.TemporaryDirectory() as d:  # les fichiers écrits par le notebook restent hors du dépôt
        NotebookClient(nb, timeout=900, kernel_name="python3", resources={"metadata": {"path": d}}).execute()
    nbformat.write(nb, path)


for p in sorted(ICI.glob("*.ipynb")):
    nb = corriger(json.load(open(p)))
    json.dump(nb, open(p, "w"), ensure_ascii=False, indent=1)
    print("corrigé :", p.name)
    if "--executer" in sys.argv and p.stem not in NON_EXECUTES:
        print("  exécution…", flush=True)
        executer(p)
