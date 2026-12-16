"""Chiffre les prototypes de formation : seuls les visiteurs qui ont le code d'accès peuvent les ouvrir.

    python3 scripts/chiffrer_formation.py                  # après une modification des pages, avec le code en cours
    python3 scripts/chiffrer_formation.py --nouveau-code   # renouvellement annuel : nouveau code, l'ancien ne marche plus

Les sources en clair (pages, laboratoires, classeur) et le code sont dans prive/, qui n'est jamais envoyé sur GitHub.
Le résultat chiffré est static/acces/formation.json (PBKDF2-SHA256 puis AES-256-GCM), déchiffré dans le navigateur
par static/js/acces.js. Nécessite : pip install cryptography.
"""
import base64, json, os, pathlib, re, secrets, shutil, subprocess, sys, tempfile
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.hashes import SHA256
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

RACINE = pathlib.Path(__file__).resolve().parent.parent
PRIVE, SORTIE = RACINE / "prive", RACINE / "static" / "acces" / "formation.json"
CODE = PRIVE / "code-acces.txt"
ITER = 600_000
PAGES = ["processus-elements-finis", "barre-traction", "portique-poutres"]
LABS_PRIVES = {p.name for p in (PRIVE / "static/js/labs").glob("*.js")}
PREFIXE = "/micado-site/"

if "--nouveau-code" in sys.argv or not CODE.exists():
    alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"   # sans I, L, O, 0, 1, faciles à confondre
    bloc = lambda: "".join(secrets.choice(alphabet) for _ in range(5))
    CODE.write_text(f"MICADO-{bloc()}-{bloc()}\n")
code = CODE.read_text().strip()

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

sel, iv = os.urandom(16), os.urandom(12)
cle = PBKDF2HMAC(SHA256(), 32, sel, ITER).derive(code.encode())
ct = AESGCM(cle).encrypt(iv, json.dumps(contenu, ensure_ascii=False).encode(), None)
b64 = lambda b: base64.b64encode(b).decode()
SORTIE.parent.mkdir(exist_ok=True)
SORTIE.write_text(json.dumps({"v": 1, "it": ITER, "salt": b64(sel), "iv": b64(iv), "ct": b64(ct)}))
print(f"{len(PAGES)} pages et {len(contenu['fichiers'])} fichier chiffrés : {SORTIE.relative_to(RACINE)} ({SORTIE.stat().st_size // 1024} Ko)")
print("code d'accès :", CODE.relative_to(RACINE))
