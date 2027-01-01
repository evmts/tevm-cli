"""Refresh data/registry.json from the public npm registry (no account, no key).

usage: python3 collect_registry.py [output.json]
The state video quotes the committed snapshot; refreshing it changes the video.
"""

import collections
import datetime
import json
import pathlib
import sys
import urllib.parse
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
PACKAGES = ["@tevm/cli", "tevm-run", "hardhat", "@foundry-rs/forge", "@foundry-rs/anvil", "ganache"]


def quarter(stamp):
    return f"{stamp[:4]}Q{(int(stamp[5:7]) + 2) // 3}"


def summarize(name, doc):
    times = {v: t for v, t in doc["time"].items() if v in doc["versions"]}
    newest = max(times, key=times.get)
    latest = doc["dist-tags"]["latest"]
    out = {
        "source": f"https://registry.npmjs.org/{name}",
        "publishedVersions": len(times),
        "latestTag": {"version": latest, "date": times[latest][:10], "bin": doc["versions"][latest].get("bin")},
        "newest": {"version": newest, "date": times[newest][:10], "bin": doc["versions"][newest].get("bin")},
    }
    if "tevm" in name:
        out["versionsPerQuarter"] = dict(sorted(collections.Counter(map(quarter, times.values())).items()))
        out["has1.0.0"] = "1.0.0" in times
    else:
        out["description"] = doc["versions"][latest].get("description")
    if name == "@tevm/cli":
        names = collections.Counter(b for v in doc["versions"].values() for b in (v.get("bin") or {}))
        out["binaryNames"] = dict(names)
    return out


def main():
    packages = {}
    for name in PACKAGES:
        with urllib.request.urlopen("https://registry.npmjs.org/" + urllib.parse.quote(name, safe="@/"), timeout=60) as r:
            packages[name] = summarize(name, json.load(r))
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    path = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "data" / "registry.json"
    path.write_text(json.dumps({"retrieved": now, "packages": packages}, indent="\t") + "\n")
    print(path)


if __name__ == "__main__":
    main()
