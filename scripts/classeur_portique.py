"""Génère le classeur Excel du prototype « portique en poutres » : static/docs/portique-poutres-calcul.xlsx

Le classeur refait tout le calcul avec des formules Excel (aucun résultat saisi en dur) :
données et sections, matrices élémentaires, assemblage 18 x 18, conditions aux limites, inversion,
déplacements, réactions et efforts. Les cases jaunes sont les données modifiables.

    python3 scripts/classeur_portique.py
    (puis recalcul par LibreOffice pour enregistrer les valeurs : voir le README)
"""
import math
import pathlib
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter as col, range_boundaries
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.formula import ArrayFormula

RACINE = pathlib.Path(__file__).resolve().parent.parent
SORTIE = RACINE / "static" / "docs" / "portique-poutres-calcul.xlsx"

# --- modèle (connectivité fixe, comme dans l'exercice)
NOEUDS = [(0, 0), (0, 1.75), (0, 3.5), (1.75, 1.75), (2.0, 1.75), (2.5, 1.75)]
ELEMENTS = [(1, 2, "HEA", "poteau bas"), (2, 3, "HEA", "poteau haut"), (3, 4, "Carré", "jambe de force"),
            (2, 4, "HEA", "traverse"), (4, 5, "HEA", "traverse"), (5, 6, "HEA", "traverse")]
BLOQUES = [1, 3]                      # nœuds encastrés
DDL = ["u", "v", "θ"]
nom_ddl = lambda g: f"{DDL[g % 3]}{g // 3 + 1}"          # g : indice global 0..17
libres = [g for g in range(18) if g // 3 + 1 not in BLOQUES]

# --- styles
ARIAL = "Arial"
F = lambda **k: Font(name=ARIAL, size=k.pop("size", 10), **k)
NAVY, STEEL, CREAM, JAUNE, GRIS = "012241", "38587B", "F9F1E6", "FFF2A8", "E8ECF0"
fill = lambda c: PatternFill("solid", start_color=c, end_color=c)
fin = Side(style="thin", color="C9D1DA")
BORD = Border(left=fin, right=fin, top=fin, bottom=fin)
CENTRE = Alignment(horizontal="center", vertical="center")
SCI = '0.000E+00;-0.000E+00;0'


def titre(ws, cell, texte, size=14):
    ws[cell] = texte; ws[cell].font = F(bold=True, size=size, color=NAVY)


def entete(ws, cell, texte):
    c = ws[cell]; c.value = texte; c.font = F(bold=True, color="FFFFFF"); c.fill = fill(NAVY); c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True); c.border = BORD


def section(ws, cell, texte):
    c = ws[cell]; c.value = texte; c.font = F(bold=True, color=STEEL, size=11)


def libelle(ws, cell, texte, gras=False):
    c = ws[cell]; c.value = texte; c.font = F(bold=gras); c.alignment = Alignment(vertical="center", wrap_text=True)


PHRASES = []


def phrase(ws, plage, aligne="left"):
    """Texte long étalé sur plusieurs colonnes fusionnées. La fusion et la hauteur de ligne sont faites à la fin
    (ajuster_phrases), une fois les largeurs de colonnes connues : la ligne a juste la hauteur du texte."""
    PHRASES.append((ws, plage, aligne))


def ajuster_phrases():
    for ws, plage, aligne in PHRASES:
        c1, r1, c2, r2 = range_boundaries(plage)
        assert r1 == r2 and all(ws.cell(r1, k).value is None for k in range(c1 + 1, c2 + 1)), (ws.title, plage)
        ws.merge_cells(plage)
        c = ws.cell(r1, c1); c.alignment = Alignment(horizontal=aligne, vertical="center", wrap_text=True)
        largeur = sum(ws.column_dimensions[col(k)].width if col(k) in ws.column_dimensions else 8.43 for k in range(c1, c2 + 1))
        lignes = max(1, math.ceil(len(c.value) / (largeur * 1.05)))   # Arial 10 : environ un caractère par unité de largeur
        ws.row_dimensions[r1].height = 15 if lignes == 1 else 13 * lignes + 3


def donnee(ws, cell, valeur, fmt=None):
    """Case modifiable : fond jaune, texte bleu."""
    c = ws[cell]; c.value = valeur; c.font = F(color="0000FF"); c.fill = fill(JAUNE); c.border = BORD; c.alignment = CENTRE
    if fmt: c.number_format = fmt


def formule(ws, cell, f, fmt=None, gras=False, fond=None):
    c = ws[cell]; c.value = f; c.font = F(bold=gras); c.border = BORD; c.alignment = CENTRE
    if fmt: c.number_format = fmt
    if fond: c.fill = fill(fond)


def etiquette(ws, cell, texte, bloque=False):
    c = ws[cell]; c.value = texte; c.font = F(bold=True, color="8A96A3" if bloque else NAVY); c.fill = fill(CREAM); c.border = BORD; c.alignment = CENTRE


wb = Workbook()
for n in ("Sheet",):
    del wb[n]
lis, don, mat, ass, res, eff = (wb.create_sheet(n) for n in ("Lisez-moi", "Données", "Matrices élémentaires", "Assemblage", "Résolution", "Efforts"))
D, M, A, R = "'Données'!", "'Matrices élémentaires'!", "'Assemblage'!", "'Résolution'!"

# =====================================================================  Données
ws = don
titre(ws, "A1", "Portique en poutres : données du calcul")
libelle(ws, "A2", "Cases jaunes : données modifiables. Toutes les autres cases sont calculées par des formules.")
ws["A2"].font = F(italic=True, color=STEEL)
phrase(ws, "A2:F2")

section(ws, "A4", "Matériau")
libelle(ws, "A5", "Module d'Young E (Pa)"); donnee(ws, "B5", 2.1e11, "0.00E+00")

section(ws, "A7", "Chargement")
libelle(ws, "A8", "Masse suspendue à chaque nœud chargé (kg)"); donnee(ws, "B8", 700, "0")
libelle(ws, "A9", "Accélération de la pesanteur g (m/s²)"); donnee(ws, "B9", 9.81, "0.00")
libelle(ws, "A10", "Force par nœud chargé F = m · g (N), vers le bas, aux nœuds 5 et 6"); formule(ws, "B10", "=B8*B9", "0.0", gras=True)

section(ws, "A12", "Tube carré (jambe de force)")
libelle(ws, "A13", "Côté C (m)"); donnee(ws, "B13", 0.15, "0.000")
libelle(ws, "A14", "Épaisseur t (m)"); donnee(ws, "B14", 0.01, "0.000")
libelle(ws, "A15", "Formule de l'inertie : 1 = exacte, en (C − 2t) ; 2 = fichier d'origine de la formation, en (C − t)"); donnee(ws, "B15", 1, "0")
libelle(ws, "A16", "Section S = C² − (C − 2t)² (m²)"); formule(ws, "B16", "=B13^2-(B13-2*B14)^2", "0.000000")
libelle(ws, "A17", "Moment quadratique Izz = [C⁴ − (C − 2t)⁴] / 12 (m⁴)"); formule(ws, "B17", "=IF(B15=2,(B13^4-(B13-B14)^4)/12,(B13^4-(B13-2*B14)^4)/12)", "0.00000E+00")
libelle(ws, "A18", "Hauteur de la section h (m)"); formule(ws, "B18", "=B13", "0.000")

section(ws, "A20", "Profilé HEA (poteau et traverse)")
libelle(ws, "A21", "Largeur L (m)"); donnee(ws, "B21", 0.15, "0.000")
libelle(ws, "A22", "Hauteur H (m)"); donnee(ws, "B22", 0.15, "0.000")
libelle(ws, "A23", "Épaisseur de l'âme tw (m)"); donnee(ws, "B23", 0.008, "0.000")
libelle(ws, "A24", "Épaisseur des semelles tf (m)"); donnee(ws, "B24", 0.01, "0.000")
libelle(ws, "A25", "Section S = L·H − (L − tw)(H − 2tf) (m²)"); formule(ws, "B25", "=B21*B22-(B21-B23)*(B22-2*B24)", "0.000000")
libelle(ws, "A26", "Moment quadratique Izz = [L·H³ − (L − tw)(H − 2tf)³] / 12 (m⁴)"); formule(ws, "B26", "=(B21*B22^3-(B21-B23)*(B22-2*B24)^3)/12", "0.00000E+00")
libelle(ws, "A27", "Hauteur de la section h (m)"); formule(ws, "B27", "=B22", "0.000")

# nœuds
section(ws, "D4", "Nœuds")
for c, t in zip("DEFG", ["Nœud", "x (m)", "y (m)", "Liaison"]):
    entete(ws, f"{c}5", t)
for i, (x, y) in enumerate(NOEUDS):
    r = 6 + i
    etiquette(ws, f"D{r}", i + 1); donnee(ws, f"E{r}", x, "0.000"); donnee(ws, f"F{r}", y, "0.000")
    formule(ws, f"G{r}", "Encastré" if i + 1 in BLOQUES else "Libre")

# éléments
section(ws, "D14", "Éléments poutre (la connectivité, c'est-à-dire les nœuds reliés par chaque élément, est fixe)")
ent = ["Élément", "Nœud i", "Nœud j", "Profilé", "L (m)", "cos φ", "sin φ", "φ (°)", "S (m²)", "Izz (m⁴)", "h (m)",
       "k1 = E·S/L", "k2 = 12·E·I/L³", "k3 = 6·E·I/L²", "k4 = 4·E·I/L", "k5 = 2·E·I/L"]
for k, t in enumerate(ent):
    entete(ws, f"{col(4 + k)}15", t)
ws.row_dimensions[15].height = 30
for e, (ni, nj, prof, _) in enumerate(ELEMENTS):
    r = 16 + e
    xi, yi = f"INDEX($E$6:$E$11,E{r})", f"INDEX($F$6:$F$11,E{r})"
    xj, yj = f"INDEX($E$6:$E$11,F{r})", f"INDEX($F$6:$F$11,F{r})"
    etiquette(ws, f"D{r}", e + 1); formule(ws, f"E{r}", ni, fond=GRIS); formule(ws, f"F{r}", nj, fond=GRIS); donnee(ws, f"G{r}", prof)
    formule(ws, f"H{r}", f"=SQRT(({xj}-{xi})^2+({yj}-{yi})^2)", "0.0000")
    formule(ws, f"I{r}", f"=({xj}-{xi})/H{r}", "0.0000")
    formule(ws, f"J{r}", f"=({yj}-{yi})/H{r}", "0.0000")
    formule(ws, f"K{r}", f"=DEGREES(ATAN2(I{r},J{r}))", "0.0")
    formule(ws, f"L{r}", f'=IF(G{r}="Carré",$B$16,$B$25)', "0.000000")
    formule(ws, f"M{r}", f'=IF(G{r}="Carré",$B$17,$B$26)', "0.00000E+00")
    formule(ws, f"N{r}", f'=IF(G{r}="Carré",$B$18,$B$27)', "0.000")
    formule(ws, f"O{r}", f"=$B$5*L{r}/H{r}", SCI)
    formule(ws, f"P{r}", f"=12*$B$5*M{r}/H{r}^3", SCI)
    formule(ws, f"Q{r}", f"=6*$B$5*M{r}/H{r}^2", SCI)
    formule(ws, f"R{r}", f"=4*$B$5*M{r}/H{r}", SCI)
    formule(ws, f"S{r}", f"=2*$B$5*M{r}/H{r}", SCI)
dv = DataValidation(type="list", formula1='"HEA,Carré"', allow_blank=False)
ws.add_data_validation(dv); dv.add("G16:G21")
libelle(ws, "D23", "k1 est la raideur en traction-compression, k2 à k5 les raideurs de flexion (unités : N/m, N et N·m).")
ws["D23"].font = F(italic=True, color=STEEL); phrase(ws, "D23:S23")
ws.column_dimensions["A"].width = 70; ws.column_dimensions["B"].width = 14; ws.column_dimensions["C"].width = 3
for k in range(4, 20):
    ws.column_dimensions[col(k)].width = 13
ws.row_dimensions[15].height = 28
ws.freeze_panes = "A4"

# =====================================================================  Matrices élémentaires
ws = mat
titre(ws, "A1", "Matrices de rigidité élémentaires")
libelle(ws, "A2", "Pour chaque élément : matrice locale [k], matrice de passage [T] (rotation d'angle φ) et matrice dans le repère global [Ke] = [T]ᵀ·[k]·[T].")
ws["A2"].font = F(italic=True, color=STEEL)
phrase(ws, "A2:W2")
KE = {}                                  # KE[e] = (ligne de départ, colonne de départ) de la matrice globale de l'élément e
for e, (ni, nj, prof, role) in enumerate(ELEMENTS):
    r0 = 4 + e * 11                      # r0 : titre de l'élément ; r0+1 : titres des matrices ; r0+2 : ddl ; r0+3 à r0+8 : valeurs
    rd = 16 + e                          # ligne de l'élément dans la feuille Données
    section(ws, f"A{r0}", f"Élément {e + 1} ({role}) : nœuds {ni} → {nj}")
    labs = [f"{d}{n}" for n in (ni, nj) for d in DDL]
    blocs = [(2, "Matrice locale [k]"), (10, "Matrice de passage [T]"), (18, "Matrice globale [Ke] = [T]ᵀ·[k]·[T]")]
    for c0, t in blocs:
        ws.cell(r0 + 1, c0).value = t; ws.cell(r0 + 1, c0).font = F(bold=True, color=STEEL)
        etiquette(ws, f"{col(c0 - 1)}{r0 + 2}", None)
        for k, l in enumerate(labs):
            etiquette(ws, f"{col(c0 + k)}{r0 + 2}", l); etiquette(ws, f"{col(c0 - 1)}{r0 + 3 + k}", l)
    r0 += 1                              # les matrices commencent une ligne plus bas que dans la première version
    k1, k2, k3, k4, k5 = (f"{D}${c}${rd}" for c in "OPQRS")
    cs, sn = f"{D}$I${rd}", f"{D}$J${rd}"
    loc = [[k1, 0, 0, "-" + k1, 0, 0], [0, k2, k3, 0, "-" + k2, k3], [0, k3, k4, 0, "-" + k3, k5],
           ["-" + k1, 0, 0, k1, 0, 0], [0, "-" + k2, "-" + k3, 0, k2, "-" + k3], [0, k3, k5, 0, "-" + k3, k4]]
    T = [[cs, sn, 0, 0, 0, 0], ["-" + sn, cs, 0, 0, 0, 0], [0, 0, 1, 0, 0, 0],
         [0, 0, 0, cs, sn, 0], [0, 0, 0, "-" + sn, cs, 0], [0, 0, 0, 0, 0, 1]]
    for i in range(6):
        for j in range(6):
            v = loc[i][j]; formule(ws, f"{col(2 + j)}{r0 + 2 + i}", f"={v}" if isinstance(v, str) else v, SCI)
            v = T[i][j]; formule(ws, f"{col(10 + j)}{r0 + 2 + i}", f"={v}" if isinstance(v, str) else v, "0.0000;-0.0000;0")
    rk = f"$B${r0 + 2}:$G${r0 + 7}"; rt = f"$J${r0 + 2}:$O${r0 + 7}"; ref = f"R{r0 + 2}:W{r0 + 7}"
    ws[f"R{r0 + 2}"] = ArrayFormula(ref, f"=MMULT(TRANSPOSE({rt}),MMULT({rk},{rt}))")
    for i in range(6):
        for j in range(6):
            c = ws.cell(r0 + 2 + i, 18 + j); c.font = F(); c.border = BORD; c.alignment = CENTRE; c.number_format = SCI; c.fill = fill("EEF6F2")
    KE[e] = (r0 + 2, 18)
ws.column_dimensions["A"].width = 7
for k in range(2, 24):
    ws.column_dimensions[col(k)].width = 12.5
for k in (8, 16):
    ws.column_dimensions[col(k)].width = 3
for k in (9, 17):
    ws.column_dimensions[col(k)].width = 7
ws.freeze_panes = "A4"

# =====================================================================  Assemblage
ws = ass
titre(ws, "A1", "Assemblage : matrice de rigidité globale [K] (18 × 18)")
libelle(ws, "A2", "Chaque case additionne les termes des matrices [Ke] des éléments qui relient les deux degrés de liberté. Lignes et colonnes grisées : degrés de liberté bloqués (nœuds 1 et 3).")
ws["A2"].font = F(italic=True, color=STEEL)
phrase(ws, "A2:S2")
ddl_el = [[3 * (ni - 1) + k for k in range(3)] + [3 * (nj - 1) + k for k in range(3)] for ni, nj, _, _ in ELEMENTS]
for g in range(18):
    b = g // 3 + 1 in BLOQUES
    etiquette(ws, f"{col(2 + g)}4", nom_ddl(g), b); etiquette(ws, f"A{5 + g}", nom_ddl(g), b)
for I in range(18):
    for J in range(18):
        termes = []
        for e, dd in enumerate(ddl_el):
            if I in dd and J in dd:
                r0, c0 = KE[e]
                termes.append(f"{M}${col(c0 + dd.index(J))}${r0 + dd.index(I)}")
        bloque = I // 3 + 1 in BLOQUES or J // 3 + 1 in BLOQUES
        formule(ws, f"{col(2 + J)}{5 + I}", "=" + "+".join(termes) if termes else 0, SCI, fond=GRIS if bloque else None)
ws.column_dimensions["A"].width = 7
for k in range(2, 20):
    ws.column_dimensions[col(k)].width = 12
ws.freeze_panes = "B5"
K_GLOBAL = "$B$5:$S$22"

# =====================================================================  Résolution
ws = res
titre(ws, "A1", "Conditions aux limites et résolution : [K]·{U} = {F}")
libelle(ws, "A2", "Les nœuds 1 et 3 sont encastrés : on supprime leurs lignes et leurs colonnes. Il reste 12 équations, résolues en inversant la matrice réduite.")
ws["A2"].font = F(italic=True, color=STEEL)
phrase(ws, "A2:S2")

# 1. vecteur des forces complet
section(ws, "A4", "① Vecteur des forces {F}")
for c, t in zip("ABC", ["Ddl", "Force (N ou N·m)", "Liaison"]):
    entete(ws, f"{c}5", t)
for g in range(18):
    r = 6 + g; b = g // 3 + 1 in BLOQUES
    etiquette(ws, f"A{r}", nom_ddl(g), b)
    if b:
        formule(ws, f"B{r}", 0, "0.0", fond=GRIS); formule(ws, f"C{r}", "bloqué (réaction)")
    elif g in (13, 16):          # v5 et v6 : charge verticale vers le bas
        formule(ws, f"B{r}", f"=-{D}$B$10", "0.0", gras=True); formule(ws, f"C{r}", "libre")
    else:
        donnee(ws, f"B{r}", 0, "0.0"); formule(ws, f"C{r}", "libre")
F_COMPLET = "$B$6:$B$23"

# 2. matrice réduite, 3. forces réduites
section(ws, "E4", "② Matrice de rigidité réduite (degrés de liberté libres : nœuds 2, 4, 5 et 6)")
for k, g in enumerate(libres):
    etiquette(ws, f"{col(6 + k)}5", nom_ddl(g)); etiquette(ws, f"E{6 + k}", nom_ddl(g))
for a, gi in enumerate(libres):
    for b, gj in enumerate(libres):
        formule(ws, f"{col(6 + b)}{6 + a}", f"={A}${col(2 + gj)}${5 + gi}", SCI)
K_RED = "$F$6:$Q$17"
entete(ws, "S5", "{F} réduit")
for a, g in enumerate(libres):
    formule(ws, f"S{6 + a}", f"=$B${6 + g}", "0.0")
F_RED = "$S$6:$S$17"

# 4. inverse, 5. déplacements réduits
section(ws, "E20", "③ Matrice réduite inversée [K]⁻¹ (fonction INVERSEMAT)")
for k, g in enumerate(libres):
    etiquette(ws, f"{col(6 + k)}21", nom_ddl(g)); etiquette(ws, f"E{22 + k}", nom_ddl(g))
ws["F22"] = ArrayFormula("F22:Q33", f"=MINVERSE({K_RED})")
for a in range(12):
    for b in range(12):
        c = ws.cell(22 + a, 6 + b); c.font = F(); c.border = BORD; c.alignment = CENTRE; c.number_format = "0.000E+00"
K_INV = "$F$22:$Q$33"
entete(ws, "S21", "{U} = [K]⁻¹·{F}")
ws["S22"] = ArrayFormula("S22:S33", f"=MMULT({K_INV},{F_RED})")
for a in range(12):
    c = ws.cell(22 + a, 19); c.font = F(bold=True); c.border = BORD; c.alignment = CENTRE; c.number_format = "0.000000E+00"; c.fill = fill("EEF6F2")

# 6. déplacements complets et réactions
section(ws, "A26", "④ Déplacements et réactions")
for c, t in zip("ABCD", ["Ddl", "Déplacement (m ou rad)", "en mm ou mrad", "Réaction (N ou N·m)"]):
    entete(ws, f"{c}27", t)
ws.row_dimensions[27].height = 30
for g in range(18):
    r = 28 + g; b = g // 3 + 1 in BLOQUES
    etiquette(ws, f"A{r}", nom_ddl(g), b)
    formule(ws, f"B{r}", 0 if b else f"=$S${22 + libres.index(g)}", "0.000000E+00", fond=GRIS if b else None)
    formule(ws, f"C{r}", f"=B{r}*1000", "0.000", gras=not b)
U_COMPLET = "$B$28:$B$45"
ws["D28"] = ArrayFormula("D28:D45", f"=MMULT({A}{K_GLOBAL},{U_COMPLET})-{F_COMPLET}")
for g in range(18):
    c = ws.cell(28 + g, 4); c.font = F(bold=g // 3 + 1 in BLOQUES); c.border = BORD; c.alignment = CENTRE; c.number_format = '0.0;-0.0;0.0'
    if g // 3 + 1 not in BLOQUES: c.font = F(color="8A96A3")

# 7. vérifications
section(ws, "E36", "⑤ Vérifications")
libelle(ws, "E37", "Flèche au nœud 6, v6 (mm)"); phrase(ws, "E37:K37"); formule(ws, "L37", "=C44", "0.000", gras=True)
libelle(ws, "E38", "Rotation au nœud 6, θ6 (mrad)"); phrase(ws, "E38:K38"); formule(ws, "L38", "=C45", "0.000", gras=True)
libelle(ws, "E39", "Somme des réactions verticales, nœuds 1 et 3 (N)"); phrase(ws, "E39:K39"); formule(ws, "L39", "=D29+D35", "0.0")
libelle(ws, "E40", "Somme des forces verticales appliquées (N)"); phrase(ws, "E40:K40"); formule(ws, "L40", "=-SUM(B7,B10,B13,B16,B19,B22)", "0.0")
libelle(ws, "E41", "Écart d'équilibre vertical (N) : nul, aux arrondis près"); phrase(ws, "E41:K41"); formule(ws, "L41", "=L39-L40", "0.000")
libelle(ws, "E42", "Somme des réactions horizontales, nœuds 1 et 3 (N) : nulle, aux arrondis près"); phrase(ws, "E42:K42"); formule(ws, "L42", "=D28+D34", "0.000")
libelle(ws, "E44", "Repères avec les données de l'exercice : v6 = −2,557 mm avec la formule exacte de l'inertie du tube carré ; v6 = −2,721 mm avec la formule du fichier d'origine de la formation.")
ws["E44"].font = F(italic=True, color=STEEL); phrase(ws, "E44:S44")
ws.column_dimensions["A"].width = 8; ws.column_dimensions["B"].width = 20; ws.column_dimensions["C"].width = 15; ws.column_dimensions["D"].width = 18
ws.column_dimensions["E"].width = 8
for k in range(6, 18):
    ws.column_dimensions[col(k)].width = 12
ws.column_dimensions["R"].width = 3; ws.column_dimensions["S"].width = 18
ws.freeze_panes = "A4"

# =====================================================================  Efforts
ws = eff
titre(ws, "A1", "Efforts et contraintes dans chaque élément")
libelle(ws, "A2", "Déplacements des deux nœuds ramenés dans le repère local de l'élément, puis efforts aux extrémités : N > 0 en traction. σ max = |N|/S + |M|max·(h/2)/Izz.")
ws["A2"].font = F(italic=True, color=STEEL)
phrase(ws, "A2:P2")
ent = ["Élément", "u i (m)", "v i (m)", "θ i (rad)", "u j (m)", "v j (m)", "θ j (rad)",
       "u i local", "v i local", "u j local", "v j local",
       "Effort normal N (N)", "Effort tranchant V (N)", "Moment au nœud i (N·m)", "Moment au nœud j (N·m)", "σ max (MPa)"]
for k, t in enumerate(ent):
    entete(ws, f"{col(1 + k)}4", t)
ws.row_dimensions[4].height = 42
for e, (ni, nj, _, _) in enumerate(ELEMENTS):
    r = 5 + e; rd = 16 + e
    etiquette(ws, f"A{r}", e + 1)
    for k, g in enumerate(ddl_el[e]):
        formule(ws, f"{col(2 + k)}{r}", f"={R}$B${28 + g}", "0.000000E+00")
    c, s = f"{D}$I${rd}", f"{D}$J${rd}"
    k1, k2, k3, k4, k5 = (f"{D}${x}${rd}" for x in "OPQRS")
    formule(ws, f"H{r}", f"={c}*B{r}+{s}*C{r}", "0.000000E+00")       # u i local
    formule(ws, f"I{r}", f"=-{s}*B{r}+{c}*C{r}", "0.000000E+00")      # v i local
    formule(ws, f"J{r}", f"={c}*E{r}+{s}*F{r}", "0.000000E+00")       # u j local
    formule(ws, f"K{r}", f"=-{s}*E{r}+{c}*F{r}", "0.000000E+00")      # v j local
    formule(ws, f"L{r}", f"={k1}*(J{r}-H{r})", "0.0", gras=True)
    formule(ws, f"M{r}", f"={k2}*(I{r}-K{r})+{k3}*(D{r}+G{r})", "0.0")
    formule(ws, f"N{r}", f"=-({k3}*(I{r}-K{r})+{k4}*D{r}+{k5}*G{r})", "0.0")
    formule(ws, f"O{r}", f"={k3}*(I{r}-K{r})+{k5}*D{r}+{k4}*G{r}", "0.0")
    formule(ws, f"P{r}", f"=(ABS(L{r})/{D}$L${rd}+MAX(ABS(N{r}),ABS(O{r}))*({D}$N${rd}/2)/{D}$M${rd})/1000000", "0.0", gras=True)
libelle(ws, "A12", "Contrainte maximale dans la structure (MPa)", gras=True); phrase(ws, "A12:O12", "right"); formule(ws, "P12", "=MAX(P5:P10)", "0.0", gras=True)
libelle(ws, "A13", "Limite d'élasticité d'un acier S235, pour comparaison (MPa)"); phrase(ws, "A13:O13", "right"); donnee(ws, "P13", 235, "0")
ws.column_dimensions["A"].width = 10
for k in range(2, 17):
    ws.column_dimensions[col(k)].width = 15
ws.freeze_panes = "B5"

# =====================================================================  Lisez-moi
ws = lis
titre(ws, "A1", "Portique en poutres : le calcul par éléments finis, étape par étape", 15)
lignes = [
    ("Classeur d'accompagnement du prototype MICADO « Poutres : fonctions de forme et assemblage d'un portique ».", False),
    ("Exercice tiré de la formation « Bases de la simulation numérique » (Xilab.tech), Atelier IA & Simulation numérique de MICADO.", False),
    ("", False),
    ("Comment l'utiliser", True),
    ("Les cases à fond jaune sont les données : vous pouvez les modifier (matériau, masse, sections, coordonnées des nœuds, profilé de chaque élément, forces).", False),
    ("Toutes les autres cases sont des formules : le classeur se recalcule entièrement à chaque modification.", False),
    ("", False),
    ("Les feuilles, dans l'ordre du calcul", True),
    ("Données : matériau, chargement, sections et moments quadratiques, nœuds, éléments et leurs raideurs k1 à k5.", False),
    ("Matrices élémentaires : pour chaque élément, matrice locale [k], matrice de passage [T] et matrice globale [Ke] = [T]ᵀ·[k]·[T].", False),
    ("Assemblage : matrice de rigidité globale [K], 18 × 18.", False),
    ("Résolution : vecteur des forces, matrice réduite 12 × 12, inversion, déplacements, réactions et vérifications d'équilibre.", False),
    ("Efforts : effort normal, effort tranchant, moments et contrainte maximale dans chaque élément.", False),
    ("", False),
    ("Hypothèses", True),
    ("Structure plane, éléments poutre à deux nœuds et trois degrés de liberté par nœud (u, v, θ), théorie d'Euler-Bernoulli, élasticité linéaire.", False),
    ("Les nœuds 1 et 3 sont encastrés. La connectivité des éléments est fixe. Les deux masses agissent verticalement aux nœuds 5 et 6.", False),
    ("Unités : mètre, newton, pascal. Les déplacements sont aussi donnés en millimètres et les rotations en milliradians.", False),
    ("Inertie du tube carré : la formule exacte est [C⁴ − (C − 2t)⁴]/12. Le fichier d'origine de la formation utilisait (C − t) : la case B15 de la feuille Données permet de retrouver ses valeurs.", False),
    ("", False),
    ("Vocation strictement pédagogique : ne pas utiliser pour du dimensionnement réel.", True),
]
for k, (t, gras) in enumerate(lignes):
    c = ws.cell(3 + k, 1); c.value = t; c.font = F(bold=gras, color=NAVY if gras else "000000", size=11 if gras else 10); c.alignment = Alignment(wrap_text=True, vertical="top")
ws.cell(26, 1).value = "Légende"; ws.cell(26, 1).font = F(bold=True, color=NAVY, size=11)
donnee(ws, "A27", "Donnée modifiable"); ws["A27"].alignment = Alignment(horizontal="left")
formule(ws, "A28", "Formule (résultat calculé)"); ws["A28"].alignment = Alignment(horizontal="left")
formule(ws, "A29", "Degré de liberté bloqué ou valeur fixe", fond=GRIS); ws["A29"].alignment = Alignment(horizontal="left")
ws.column_dimensions["A"].width = 150
ws.sheet_view.showGridLines = False

ajuster_phrases()
wb.active = 0
wb.calculation.fullCalcOnLoad = True     # Excel recalcule tout à l'ouverture
SORTIE.parent.mkdir(exist_ok=True)
wb.save(SORTIE)
print("classeur :", SORTIE.relative_to(RACINE))
