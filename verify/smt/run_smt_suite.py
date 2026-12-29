"""Check reviewed production files before solving each model from the repository root."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument("--check", action="store_true", help="check source pins only")
args = parser.parse_args()
root = Path(__file__).resolve().parent
pins = json.loads((root / "model_pins.json").read_text())
required = {"packages/tevm-cli/src/utils/global-options.ts", "packages/tevm-cli/src/utils/session.ts"} | {
    f"packages/tevm-run/src/{name}.js" for name in ("configPath", "tevm-run", "parseArgs", "run", "runArgs")
}
if set(pins) != required:
    raise SystemExit("incomplete source pin inventory")
for name, digest in pins.items():
    if hashlib.sha256((root.parent.parent / name).read_bytes()).hexdigest() != digest:
        raise SystemExit(f"source pin drift: {name}")
print(f"{len(pins)} source pins verified")
if not args.check:
    proofs = sorted((root / "proofs").glob("*.smt2"))
    if {p.stem for p in proofs} != {"json", "config", "exit", "replay", "script"}:
        raise SystemExit("unexpected proof inventory")
    for proof in proofs:
        run = subprocess.run(["z3", "-T:30", str(proof)], capture_output=True, text=True, check=True)
        if run.stdout.splitlines() != ["sat", "unsat"] or run.stderr:
            raise SystemExit(f"{proof.name}: {run.stdout} {run.stderr}")
    print(f"{len(proofs)} satisfiable models and counterexample exclusions verified")
