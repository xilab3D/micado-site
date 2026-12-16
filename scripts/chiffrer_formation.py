"""Chiffre les prototypes de formation : seuls les visiteurs qui ont le code d'accès peuvent les ouvrir.

    python3 scripts/chiffrer_formation.py                  # après une modification des pages, avec le code en cours
    python3 scripts/chiffrer_formation.py --nouveau-code   # renouvellement annuel : nouveau code, l'ancien ne marche plus
    python3 scripts/chiffrer_formation.py --provisoire 2027-01-31   # code en plus, valable jusqu'à cette date incluse

Le contenu est chiffré avec une clé tirée au hasard ; chaque code ouvre sa propre copie de cette clé. Un code provisoire
est refusé par la page après sa date, et sa copie de la clé est retirée du site au 1er du mois (.github/workflows/hugo.yml).

Les sources en clair (pages, laboratoires, classeur) et le code sont dans prive/, qui n'est jamais envoyé sur GitHub.
Le résultat chiffré est static/acces/formation.json (PBKDF2-SHA256 puis AES-256-GCM), déchiffré dans le navigateur
par static/js/acces.js. Nécessite : pip install cryptography.
"""
import base64, datetime, json, os, pathlib, re, secrets, shutil, subprocess, sys, tempfile
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

RACINE = pathlib.Path(__file__).resolve().parent.parent
PRIVE, SORTIE = RACINE / "prive", RACINE / "static" / "acces" / "formation.json"
CODES = PRIVE / "codes.json"
ITER = 600_000
PAGES = ["processus-elements-finis", "barre-traction", "portique-poutres"]
LABS_PRIVES = {p.name for p in (PRIVE / "static/js/labs").glob("*.js")}
PREFIXE = "/micado-site/"

bloc = lambda: "".join(secrets.choice("ABCDEFGHJKMNPQRSTUVWXYZ23456789") for _ in range(5))   # sans I, L, O, 0, 1, faciles à confondre
aujourdhui = datetime.date.today()
codes = json.loads(CODES.read_text()) if CODES.exists() else []
codes = [c for c in codes if not c["fin"] or c["fin"] >= aujourdhui.isoformat()]
if "--nouveau-code" in sys.argv or all(c["fin"] for c in codes):
    codes = [{"code": f"MICADO-{bloc()}-{bloc()}", "usage": f"annuel {aujourdhui.year}-{aujourdhui.year + 1}", "fin": None}] + [c for c in codes if c["fin"]]
if "--provisoire" in sys.argv:
    fin = datetime.date.fromisoformat(sys.argv[sys.argv.index("--provisoire") + 1]); assert fin >= aujourdhui
    codes.append({"code": f"ESSAI-{bloc()}-{bloc()}", "usage": "provisoire", "fin": fin.isoformat()})
CODES.write_text(json.dumps(codes, indent=2, ensure_ascii=False))


# construction du site complet dans un dossier temporaire, pages privées comprises
with tempfile.TemporaryDirectory() as tmp:
    src, out = pathlib.Path(tmp) / "src", pathlib.Path(tmp) / "out"
    shutil.copytree(RACINE, src, ignore=shutil.ignore_patterns(".git", "public", "resources", "prive"))
    for d in ("content", "static"):
        shutil.copytree(PRIVE / d, src / d, dirs_exist_ok=True)
    subprocess.run(["hugo", "--quiet", "-s", str(src), "-d", str(out), "--baseURL", "https://exemple.fr" + PREFIXE], check=True)
    contenu = {"pages": {}, "fichiers": {}}
    for slug in PAGES:
        t = (out / "prototypes" / slug / "index.html").read_text()
        t = t[t.index("<main>") + 6: t.index("</main>")]
        scripts = []
        for m in re.finditer(r'<script src="([^"]+)"[^>]*></script>', t):
            nom = m[1].split("?")[0].rsplit("/", 1)[-1]
            scripts.append({"code": (PRIVE / "static/js/labs" / nom).read_text()} if nom in LABS_PRIVES else {"src": m[1].replace(PREFIXE, "{{BASE}}", 1)})
        t = re.sub(r"<script\b.*?</script>", "", t, flags=re.S)
        assert "nb-body" in t and scripts, slug
        contenu["pages"][slug] = {"html": t.replace(f'"{PREFIXE}', '"{{BASE}}'), "scripts": scripts}
for f in sorted((PRIVE / "static/docs").glob("*.xlsx")):
    contenu["fichiers"][f.name] = base64.b64encode(f.read_bytes()).decode()

b64 = lambda b: base64.b64encode(b).decode()
sel, iv, cle = os.urandom(16), os.urandom(12), os.urandom(32)
ct = AESGCM(cle).encrypt(iv, json.dumps(contenu, ensure_ascii=False).encode(), None)
acces = []
for c in codes:
    n, fin = os.urandom(12), c["fin"] or ""
    k = PBKDF2HMAC(SHA256(), 32, sel, ITER).derive(c["code"].encode())
    acces.append({"fin": fin, "iv": b64(n), "cle": b64(AESGCM(k).encrypt(n, cle, fin.encode()))})   # la date est authentifiée avec la clé
SORTIE.parent.mkdir(exist_ok=True)
SORTIE.write_text(json.dumps({"v": 2, "it": ITER, "salt": b64(sel), "acces": acces, "iv": b64(iv), "ct": b64(ct)}))
print(f"{len(PAGES)} pages et {len(contenu['fichiers'])} fichier chiffrés : {SORTIE.relative_to(RACINE)} ({SORTIE.stat().st_size // 1024} Ko)")
print(f"{len(codes)} code(s) en service, dans {CODES.relative_to(RACINE)} :", ", ".join(c["usage"] + (f" jusqu'au {c['fin']}" if c["fin"] else "") for c in codes))
