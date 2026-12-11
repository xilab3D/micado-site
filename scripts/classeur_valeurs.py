"""Enregistre dans le classeur du portique le résultat de chaque formule (valeurs « en cache »).

Pourquoi : un classeur écrit par openpyxl ne contient que les formules. Excel les calcule à l'ouverture,
mais pas en « mode protégé » (fichier téléchargé, sous Windows) ni dans les aperçus : les cases y
apparaîtraient vides. Ce script calcule toutes les formules avec le paquet Python « formulas »
(moteur indépendant d'Excel), puis écrit chaque résultat à côté de sa formule. Les formules restent en place.

    pip install formulas          # une seule fois, de préférence dans un environnement virtuel
    python3 scripts/classeur_portique.py && python3 scripts/classeur_valeurs.py
"""
import pathlib, shutil, sys, tempfile, warnings, zipfile
import xml.etree.ElementTree as ET

warnings.filterwarnings("ignore")
import formulas
from openpyxl import load_workbook
from openpyxl.utils import coordinate_to_tuple, get_column_letter, range_boundaries

RACINE = pathlib.Path(__file__).resolve().parent.parent
FICHIER = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else RACINE / "static" / "docs" / "portique-poutres-calcul.xlsx"
NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
ET.register_namespace("", NS)
ET.register_namespace("r", "http://schemas.openxmlformats.org/officeDocument/2006/relationships")

# 1. calcul de toutes les formules
sol = formulas.ExcelModel().loads(str(FICHIER)).finish().calculate()
livre = FICHIER.name


def valeur(feuille, ref):
    pre = f"'[{livre}]{feuille.upper()}'!"
    v = sol.get(pre + ref)
    if v is not None:
        v = v.value
        return v[0, 0] if hasattr(v, "shape") else v
    r, c = coordinate_to_tuple(ref)                       # case d'une formule matricielle : rangée sous le nom de sa plage
    for k in sol:
        if isinstance(k, str) and k.startswith(pre) and ":" in k:
            c0, r0, c1, r1 = range_boundaries(k[len(pre):])
            if r0 <= r <= r1 and c0 <= c <= c1:
                return sol[k].value[r - r0, c - c0]
    raise KeyError(pre + ref)


# 2. écriture des valeurs dans le XML de chaque feuille
noms = load_workbook(FICHIER).sheetnames                  # feuille n -> xl/worksheets/sheet<n>.xml (ordre d'openpyxl)
tmp = pathlib.Path(tempfile.mkdtemp()) / FICHIER.name
total = 0
with zipfile.ZipFile(FICHIER) as zin, zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        if item.filename.startswith("xl/worksheets/sheet") and item.filename.endswith(".xml"):
            feuille = noms[int(item.filename[len("xl/worksheets/sheet"):-4]) - 1]
            racine = ET.fromstring(data)
            cases = {c.get("r"): c for c in racine.iter(f"{{{NS}}}c")}
            a_remplir = set()
            for ref, c in cases.items():
                f = c.find(f"{{{NS}}}f")
                if f is None:
                    continue
                if f.get("t") == "array":                 # toutes les cases de la plage reçoivent une valeur
                    c0, r0, c1, r1 = range_boundaries(f.get("ref"))
                    a_remplir |= {f"{get_column_letter(cc)}{rr}" for rr in range(r0, r1 + 1) for cc in range(c0, c1 + 1)}
                else:
                    a_remplir.add(ref)
            for ref in sorted(a_remplir):
                c = cases[ref]
                x = float(valeur(feuille, ref))
                v = c.find(f"{{{NS}}}v")
                if v is None:
                    v = ET.SubElement(c, f"{{{NS}}}v")
                v.text = repr(x)
                total += 1
            data = b'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + ET.tostring(racine, encoding="utf-8")
        zout.writestr(item, data)
shutil.move(str(tmp), str(FICHIER))
print(f"{total} résultats de formules enregistrés dans {FICHIER.name}")
