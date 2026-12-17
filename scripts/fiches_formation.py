"""Fiches PDF des formations, à la charte MICADO (navy, vert, rose, crème ; Trebuchet MS et Calibri).

    python3 scripts/fiches_formation.py     # lit data/formations.json, écrit static/docs/formation-*.pdf

Le texte des fiches et celui de la page Formation viennent du même fichier. Nécessite Google Chrome, et Word pour Calibri.
"""
import base64, html, json, pathlib, re, subprocess, tempfile

RACINE = pathlib.Path(__file__).resolve().parent.parent
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
DF = pathlib.Path("/Applications/Microsoft Word.app/Contents/Resources/DFonts")
b64 = lambda p: base64.b64encode(p.read_bytes()).decode()
e = lambda t: html.escape(t, quote=False).replace(" :", "&nbsp;:").replace(" ?", "&nbsp;?").replace(" ;", "&nbsp;;").replace(" €", "&nbsp;€")
LOGO = "data:image/png;base64," + b64(RACINE / "static/img/logo-micado.png")
POLICES = "".join(f"@font-face{{font-family:Cal;src:url(data:font/ttf;base64,{b64(DF / f)});font-weight:{w};font-style:{s}}}" for f, w, s in
                  (("Calibri.ttf", 400, "normal"), ("Calibrib.ttf", 700, "normal"), ("Calibrii.ttf", 400, "italic")) if (DF / f).exists())
CSS = POLICES + """
@page{size:A4;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact}
body{margin:0;font:10.2pt/1.34 Cal,Calibri,sans-serif;color:#012241}
.page{position:relative;width:210mm;height:297mm;padding:8mm 16mm 17mm;overflow:hidden;break-after:page;border-top:2.4mm solid #007050}
h1,h2,h3,.t{font-family:"Trebuchet MS",sans-serif;font-weight:700;margin:0}
.tete{display:flex;justify-content:space-between;align-items:center;margin-bottom:3mm}.tete img{height:13mm}
.sur{font:700 8.4pt "Trebuchet MS";letter-spacing:.16em;text-transform:uppercase;color:#007050}
.titre{background:#012241;color:#fff;border-radius:3mm;padding:6mm 8mm}.titre .sur{color:#FEBFCC}
.titre h1{font-size:18.5pt;line-height:1.17;margin:1.5mm 0}.titre p{margin:0;font-style:italic;color:#dfe6ec;font-size:11pt}
.faits{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin:3.5mm 0 4mm}
.faits div{background:#F9F1E6;border-radius:2mm;padding:2.4mm 3mm;text-align:center;font-size:9pt;color:#4B5D72}.faits b{display:block;font:700 13.5pt "Trebuchet MS";color:#007050}
h2{font-size:12.6pt;color:#012241;margin:3.4mm 0 1.6mm}h2::before{content:"";display:inline-block;width:2mm;height:3.6mm;background:#007050;border-radius:1mm;margin-right:2.4mm;vertical-align:-.3mm}
p{margin:0 0 1.6mm}ul{margin:0;padding:0;list-style:none}li{position:relative;padding-left:4.2mm;margin:.5mm 0}li::before{content:"";position:absolute;left:.6mm;top:1.75mm;width:1.5mm;height:1.5mm;border-radius:50%;background:#00A274}
.deux{display:grid;grid-template-columns:1fr 1fr;gap:5mm;align-items:start}.carte{background:#F9F1E6;border-radius:2.5mm;padding:3.4mm 4.4mm}
.jour{border:.35mm solid #E4DCCF;border-radius:2.5mm;overflow:hidden;background:#fff}.jour>h3{background:#007050;color:#fff;font-size:10.6pt;padding:2.2mm 4mm}.jour.j2>h3{background:#38587B}
.jour .c{padding:2.5mm 5mm 5mm;font-size:11pt;line-height:1.36}.jour li{margin:1mm 0}.jour li::before{top:2mm}.jour h4{margin:3.4mm 0 1mm!important}.jour .cle{padding:.5mm 1.8mm 2.5mm}.jour .cle h4{margin-top:2mm!important}.jour h4{font:700 10.2pt "Trebuchet MS";margin:1.9mm 0 .6mm;color:#012241}
.cle{background:#FFE3E9;border-radius:2mm;margin:1mm -1.8mm 0;padding:.1mm 1.8mm 1.2mm}
.prix{background:#012241;color:#fff;border-radius:2.5mm;padding:4mm 5mm;display:grid;grid-template-columns:1fr 1fr;gap:2mm 6mm}.prix b{display:block;font:700 13pt "Trebuchet MS";color:#FEBFCC}.prix small{font-size:9.4pt}.prix p{grid-column:1/-1;margin:0;font-size:9pt;color:#dfe6ec}
.form{border-left:1.2mm solid #007050;background:#F9F1E6;border-radius:0 2.5mm 2.5mm 0;padding:3.2mm 5mm;margin-top:4mm}.form .t{font-size:11.4pt}.form i{color:#4B5D72;font-size:9.5pt}.form p{margin:.8mm 0 0}
.der{display:grid;grid-template-columns:repeat(4,1fr);gap:0 7mm;margin-top:4mm}.et{position:relative;background:#F9F1E6;border-top:1.2mm solid #007050;border-radius:2.5mm;padding:4mm 3.4mm 3.6mm;font-size:9.6pt;line-height:1.28}
.et svg,.port svg{width:10mm;height:10mm;fill:none;stroke:#007050;stroke-width:2.6;stroke-linejoin:round;stroke-linecap:round}.et small{display:block;margin-top:1.5mm;font:700 7pt "Trebuchet MS";letter-spacing:.07em;text-transform:uppercase;color:#38587B}.et h3{font-size:11pt;margin:.3mm 0 1mm}.et p{margin:0}
.et i{position:absolute;right:3mm;top:2.4mm;font:700 17pt "Trebuchet MS";color:#d8cdb9}.fl::after{content:"";position:absolute;left:calc(100% + 1.5mm);top:50%;width:2.8mm;height:2.8mm;border:solid #007050;border-width:.9mm .9mm 0 0;transform:translateY(-50%) rotate(45deg)}
.et.nv{background:#012241;border-color:#FEBFCC;color:#fff}.nv small{color:#FEBFCC}.et.nv svg{stroke:#FEBFCC}.nv i{color:#38587B}
.port{position:relative;grid-column:2/5;margin-top:7mm;display:flex;gap:4mm;align-items:center;background:#FFE3E9;border:.45mm dashed #012241;border-radius:2.5mm;padding:2.6mm 5mm}.port svg{stroke:#012241}.port h3{font-size:11pt}.port p{margin:0;font-size:9.8pt}.port::before{content:"";position:absolute;left:50%;bottom:100%;height:7mm;border-left:.45mm dashed #012241}
.form .gris,.gris{color:#4B5D72;font-size:9.2pt}.pied{position:absolute;left:16mm;right:16mm;bottom:7.5mm;border-top:.25mm solid #E4DCCF;padding-top:1.8mm;display:flex;justify-content:space-between;font-size:8.3pt;color:#4B5D72}.pied b{color:#007050}
"""


def deroule():
    """Reprend le schéma de la page Formations (layouts/partials/views/formations.html) : un seul texte pour le site et les fiches."""
    v = (RACINE / "layouts/partials/views/formations.html").read_text()
    v = v[v.index('<ol class="deroule">'): v.index("</ol>", v.index('<ol class="deroule">'))]
    L = re.findall(r'<li class="(et[^"]*|portail)">(.*?)</li>', v, re.S); assert len(L) == 5
    o = ""
    for n, (c, x) in enumerate(L, 1):
        x = x.replace(" :", "&nbsp;:")
        o += f'<div class="port">{x}</div>' if c == "portail" else f'<div class="et{" nv" if "cle" in c else ""}{" fl" if n < 4 else ""}"><i>{n}</i>{x}</div>'
    return f'<div class="der">{o}</div>'


DEROULE = deroule()
ul = lambda L: "<ul>" + "".join(f"<li>{e(x)}</li>" for x in L) + "</ul>"
tete = lambda t: f'<div class="tete"><span class="sur">{t}</span><img src="{LOGO}" alt="MICADO"></div>'


def page(f, n, corps):
    return f'<section class="page">{corps}<div class="pied"><span><b>MICADO</b> · {e(f["titre"])}</span><span>{f["code"]} · Page {n} / 3</span></div></section>'


def jour(j, n):
    blocs = "".join(f'<div{" class=cle" if b.get("cle") else ""}><h4>{e(b["titre"])}</h4>{ul(b["points"])}</div>' for b in j["blocs"])
    return f'<div class="jour j{n}"><h3>Jour {n} · {e(j["titre"])}</h3><div class="c">{blocs}</div></div>'


def fiche(f):
    fo = f["formateur"]
    p1 = f'''{tete("Organisme certifié Qualiopi")}<div class="titre"><span class="sur">Formation · {f["code"]}</span><h1>{e(f["titre"])}</h1><p>{e(f["soustitre"])}</p></div>
<div class="faits"><div><b>2 jours</b>14 heures</div><div><b>1 à 5</b>participants</div><div><b>À distance</b>ou sur site</div><div><b>QCM</b>Certification MICADO</div></div>
<h2>Présentation</h2><p>{e(f["presentation"])}</p>{ul(f["points"])}
<h2>Objectifs pédagogiques</h2>{ul(f["objectifs"])}
<h2>Prérequis et participants</h2><div class="deux"><div class="carte"><h3 style="font-size:10.4pt;margin-bottom:1mm">Prérequis</h3>{ul(f["prerequis"])}</div><div class="carte"><h3 style="font-size:10.4pt;margin-bottom:1mm">Profils des participants</h3>{ul([f["public"]])}</div></div>
<div class="form"><span class="t">{e(fo["titre"])}</span>{"<br><i>" + e(fo["role"]) + "</i>" if fo["role"] else ""}<p>{e(fo["texte"])}</p></div>{"<p class=gris style='margin-top:4mm'>" + e(f["note"]) + "</p>" if f["note"] else ""}'''
    h3 = lambda t: f'<h3 style="font-size:10.4pt;margin-bottom:1mm">{t}</h3>'
    p2 = f'''{tete("Programme détaillé")}<div class="deux">{jour(f["jours"][0], 1)}{jour(f["jours"][1], 2)}</div>'''
    p3 = f'''{tete("Déroulement et informations pratiques")}<h2>Une formation adaptée à votre contexte</h2><p>Chaque formation est préparée avec vous : le programme, les exemples et les exercices partent de vos produits, de vos outils et de vos questions.</p>
{DEROULE}
<h2 style="margin-top:7mm">Informations pratiques</h2><div class="deux"><div class="carte">{h3("Modalités et qualification")}{ul(["2 jours (14 heures), à distance (visioconférence) ou sur site"] + f["modalites"] + ["Certification MICADO : compétences validées par le formateur (QCM)"])}</div>
<div class="carte">{h3("Accès à la formation")}{ul(["Dates et délais d'accès : fixés avec vous, contactez-nous", "Situation de handicap : signalez-nous vos besoins avant l'inscription, nous étudions avec vous les adaptations possibles"])}</div></div>
<div class="prix" style="margin-top:5mm"><div><b>1 600 € HT / jour</b>pour un groupe de 5 personnes maximum *<br><small>soit 3 200 € HT pour les 2 jours</small></div><div><b>1 056 € HT / jour</b>pour 1 personne *<br><small>soit 2 112 € HT pour les 2 jours</small></div><p>* Formation à distance ou sur site. Sur site, les frais de déplacement et de logement du formateur s'ajoutent. Tarif adhérent MICADO : nous contacter.</p></div>
<div class="form"><span class="t">Nous contacter : Association Française MICADO</span><p><b>gestion@afmicado.com</b> · 29 rue Saunerie, 04200 Sisteron · Organisme de formation certifié Qualiopi</p><p class="gris">SIREN 303 891 915 · SIRET 303 891 915 00090 · TVA intracommunautaire FR14 303 891 915</p></div>'''
    return f'<!doctype html><html lang="fr"><meta charset="utf-8"><title>{e(f["titre"])} · Formation MICADO</title><style>{CSS}</style>{page(f, 1, p1)}{page(f, 2, p2)}{page(f, 3, p3)}</html>'


for f in json.loads((RACINE / "data/formations.json").read_text()):
    with tempfile.TemporaryDirectory() as d:
        h = pathlib.Path(d) / "fiche.html"; h.write_text(fiche(f))
        sortie = RACINE / "static" / f["pdf"]
        subprocess.run([CHROME, "--headless=new", "--disable-gpu", f"--user-data-dir={d}/profil", "--no-pdf-header-footer", f"--print-to-pdf={sortie}", h.as_uri()], check=True, capture_output=True, timeout=90)
    print(sortie.relative_to(RACINE), sortie.stat().st_size // 1024, "Ko")
