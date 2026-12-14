"""Validate and package the Next.js static output for dashboard Direct Upload."""
import hashlib
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend/out"
DEST = ROOT / "evidence/riskforge-ai-v0.1.0-pages.zip"
FORBIDDEN = re.compile(
    rb"RISKFORGE_TOKEN|postgres(?:ql)?(?:\+psycopg)?://|/api/console|/v1/experiments|"
    rb"127\.0\.0\.1:(?:800[01]|3000|55432|11434)|https?://localhost[:/]|"
    rb"[a-z]:[\\/]+users[\\/]|/home/[^/]+/|<think>|"
    rb"-----BEGIN [A-Z ]*PRIVATE KEY-----|bearer\s+[a-z0-9._-]{16,}", re.I)
SENSITIVE = re.compile(r"^(?:reasoning.*|thinking|prompt|messages|content|token|api_key|"
                       r"password|secret|authorization|cookie|email|iban|pan|card_number)$", re.I)


def review(value):
    if isinstance(value, dict):
        for key, item in value.items():
            if SENSITIVE.match(key):
                raise ValueError("Sensitive JSON field " + key)
            review(item)
    elif isinstance(value, list):
        for item in value:
            review(item)
    elif isinstance(value, str) and re.fullmatch(
            r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", value):
        return
    elif isinstance(value, str) and (FORBIDDEN.search(value.encode()) or
                                    re.search(r"[\w.-]+@[\w.-]+\.\w+|\b(?:\d[ -]?){13,19}\b", value)):
        raise ValueError("Review potential personal data in JSON")


def package():
    files = {}
    for file in sorted(OUT.rglob("*")):
        if file.is_symlink() or not file.resolve().is_relative_to(OUT.resolve()):
            raise ValueError("Unexpected link")
        if not file.is_file():
            continue
        name = file.relative_to(OUT).as_posix()
        data = file.read_bytes()
        if (name not in {"_headers", "THIRD-PARTY-NOTICES.txt", "index.html", "404.html", "_not-found.html"}
                and not (name.startswith("_next/static/") and file.suffix in {".js", ".css", ".woff2"})
                and not (name.startswith("recordings/") and file.suffix == ".json")
                and not (name.startswith("_not-found/__next.") and file.suffix == ".txt")
                and not (file.parent == OUT and file.suffix == ".txt"
                         and file.stem.startswith(("index", "__next", "_not-found")))):
            raise ValueError("Unexpected export path " + name)
        if len(data) > 25 * 1024**2 or FORBIDDEN.search(data) or b"sourceMappingURL=data:" in data:
            raise ValueError("Review asset " + name)
        if file.suffix == ".json":
            review(json.loads(data))
            if data != (ROOT / "frontend/public" / name).read_bytes():
                raise ValueError("Recording changed during build")
        files[name] = data
    if not {"index.html", "_headers", "THIRD-PARTY-NOTICES.txt", "recordings/index.json",
            "recordings/diagnostics.json"} <= files.keys() or len(files) > 1000:
        raise ValueError("Check required files and Pages limits")
    ids = {f"recordings/{r['id']}.json" for r in json.loads(files["recordings/index.json"])["items"]}
    if ids != {n for n in files if n.startswith("recordings/")} - {
            "recordings/index.json", "recordings/diagnostics.json"}:
        raise ValueError("Recording manifest mismatch")
    DEST.parent.mkdir(exist_ok=True)
    with ZipFile(DEST, "w", ZIP_DEFLATED) as archive:
        for name, data in files.items():
            archive.writestr(name, data)
    with ZipFile(DEST) as archive:
        if archive.testzip() or any(archive.read(n) != data for n, data in files.items()):
            raise ValueError("Archive verification failed")
    print(DEST, DEST.stat().st_size, "bytes,", len(files), "files")
    print("Largest asset", max(map(len, files.values())), "bytes")
    print("SHA256", hashlib.sha256(DEST.read_bytes()).hexdigest())


if __name__ == "__main__":
    package()
