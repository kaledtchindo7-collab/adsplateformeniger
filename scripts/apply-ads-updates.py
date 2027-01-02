#!/usr/bin/env python3
"""Applique les mises à jour ADS — payload auto-vérifié par SHA-256.
Le payload arrive en fragments (scripts/ads-payload-parts/part-*.txt),
concaténés puis contrôlés globalement ; le SHA-256 de CHAQUE fichier est
ensuite vérifié avant tout push. En cas de moindre écart, rien n'est poussé."""
import base64, glob, gzip, hashlib, json, os, subprocess, sys

PAYLOAD_SHA = "f7aa95c2dc3c2d73980e17bb6167fc07ea8156b8cae5cc17e22ed9b06f0d5b7f"

def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.chdir(root)
    parts_dir = os.path.join("scripts", "ads-payload-parts")
    chunks = []
    for path in sorted(glob.glob(os.path.join(parts_dir, "part-*.txt"))):
        with open(path, encoding="ascii") as f:
            chunks.append("".join(f.read().split()))
    if not chunks:
        sys.exit("ERREUR : aucun fragment de payload trouvé — abandon.")
    gz = base64.b64decode("".join(chunks))
    if hashlib.sha256(gz).hexdigest() != PAYLOAD_SHA:
        sys.exit("ERREUR : payload corrompu — abandon.")
    data = json.loads(gzip.decompress(gz).decode("utf-8"))

    # 1. Fichiers nouveaux / réécrits
    for path, content in data["writes"].items():
        d = os.path.dirname(path)
        if d:
            os.makedirs(d, exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(content)

    # 2. Modifications positionnelles (par lignes, de la fin vers le début)
    for path, ops in data["edits"].items():
        with open(path, encoding="utf-8") as f:
            lines = f.read().split("\n")
        for off, count, text in sorted(ops, key=lambda o: -o[0]):
            lines[off : off + count] = text.split("\n") if text else []
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write("\n".join(lines))

    # 3. Vérification intégrale : tout doit correspondre au SHA-256 attendu
    for path, sha in data["expected"].items():
        with open(path, "rb") as f:
            actual = hashlib.sha256(f.read()).hexdigest()
        if actual != sha:
            sys.exit(f"ERREUR SHA-256 {path} : {actual} != {sha} — RIEN n'a été poussé.")

    def run(*cmd):
        subprocess.run(cmd, check=True)

    # 4. Commits groupés avec les messages d'origine
    for group in data["groups"]:
        for p in group["paths"]:
            run("git", "add", "--", p)
        run("git", "commit", "-m", group["message"])

    # 5. Push, puis suppression des fichiers temporaires
    run("git", "push", "origin", "HEAD:main")
    run("git", "rm", "-q", "-r", "--", "scripts/ads-payload-parts")
    run("git", "rm", "-q", "--", "scripts/apply-ads-updates.py", ".github/workflows/apply-ads-updates.yml")
    run("git", "commit", "-m", data["cleanup_message"])
    run("git", "push", "origin", "HEAD:main")
    print("OK : mises à jour ADS appliquées, vérifiées et poussées.")

if __name__ == "__main__":
    main()
