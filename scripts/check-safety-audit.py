"""Reconcile runtime boundary files with the reviewed SAFETY.md inventory."""
from pathlib import Path
import hashlib
import re

sources = {}
boundary = re.compile(r"""(?:from\s*['"](?:node:)?(?:fs(?:/promises)?|child_process|https?|net)['"]|process\.exit\(|await \$`|process\.env\[[^\]]+\]\s*=(?!=)|createMemoryClient\(|from\s*['"]zustand['"]|createStore\(|\.tevm(?:SetAccount|LoadState|Mine)\()""")
for path in Path("packages").glob("*/src/**/*"):
    if path.suffix not in {".tsx", ".js", ".ts"} or ".spec." in path.name or not path.is_file():
        continue
    if boundary.search(path.read_text()):
        sources[str(path)] = hashlib.sha256(path.read_bytes()).hexdigest()
rows = re.findall(r"^\| `(packages/[^\x60]+)` \| `([0-9a-f]{64})` \| \[(?:FV|FUZZ|TEST|ARG)\] .+ \|$", Path("SAFETY.md").read_text(), re.M)
delta = sorted(set(sources.items()) ^ set(rows))
if not sources or delta or len(dict(rows)) != len(rows):
    raise SystemExit(f"Safety inventory drift: {delta}")
print(f"{len(rows)} runtime boundary files verified")
