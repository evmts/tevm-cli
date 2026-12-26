"""Scenes for the three tevm-cli videos. Every figure and output comes from data/."""

import datetime
import json
import pathlib

from kit import (BLUE, GREEN, INK, LINE, MUTED, PALE_BLUE, PALE_GREEN, PALE_RED, RED, WHITE, Scene)

DATA = pathlib.Path(__file__).resolve().parent / "data"
SOURCE = json.loads((DATA / "source.json").read_text())
REG = json.loads((DATA / "registry.json").read_text())
TUT = json.loads((DATA / "transcript.json").read_text())
HEIGHT = json.loads((DATA / "height.json").read_text())

NPM = REG["packages"]
CLI = NPM["@tevm/cli"]
STEPS = {s["id"]: s for s in TUT["steps"]}
EX = SOURCE["excerpts"]


def nice(date):
    d = datetime.date.fromisoformat(date)
    return f"{d.day} {d:%b %Y}"


def result(step):
    return json.loads(STEPS[step]["stdout"])["result"]


ADDRESS = result("deploy")["createdAddress"]
SHORT = f"{ADDRESS[:6]}…{ADDRESS[-4:]}"
SLOT_ON_DISK = next(iter(TUT["storedSlot"].values()))
ROWS = {r["height"]: r["medianMs"] for r in HEIGHT["rows"]}
TOP = max(ROWS)

# ---------------------------------------------------------------- state


def st_title(c):
    c.heading("1.0.0 in source, unreleased on npm", f"State of the project, {nice(REG['retrieved'])}")
    for i, (x, tag, ver, sub, col, pale) in enumerate([
        (56, "Repository", SOURCE["sourceVersion"], f"commit {SOURCE['commit'][:7]}, {nice(SOURCE['commitDate'])}", GREEN, PALE_GREEN),
        (660, "npm, newest publish", CLI["newest"]["version"], f"published {nice(CLI['newest']['date'])}", RED, PALE_RED),
    ]):
        with c.show(0, 0.3 + 1.6 * i):
            c.rect(x, 190, x + 564, 440, pale, col)
            c.text(x + 32, 238, tag, 24, fill=col, face="bold")
            c.text(x + 32, 338, ver, 58, "monob")
            c.text(x + 32, 398, sub, 22, fill=MUTED)
    with c.show(1):
        c.text(56, 510, "Sources: the repository at that commit, and the public npm registry.", 22, fill=MUTED)


def st_who(c):
    c.heading("Who it is built for", "As described in the project's own docs")
    rows = [("Shell user", "One-off reads and state edits", "tevm get-account"),
            ("CI job", "A pinned fork that repeats", "tevm session ci --fork-block …"),
            ("Agent", "JSON out, and never an editor", "tevm call --json")]
    for i, (who, what, cmd) in enumerate(rows):
        y = 170 + 118 * i
        with c.show(0 if i == 0 else 1, 0.4 if i < 2 else 1.2):
            c.rect(56, y, 1224, y + 98)
            c.text(88, y + 60, who, 28, "bold", BLUE)
            c.text(290, y + 60, what, 24)
            c.rect(716, y + 22, 1200, y + 76, INK)
            c.text(738, y + 57, cmd, 21, "mono", WHITE, right=1190)
    with c.show(1, 2.2):
        c.text(56, 566, "Actual users: not measured", 24, "bold", RED)


def quarters():
    counts = CLI["versionsPerQuarter"]
    return [(f"{y}Q{q}", counts.get(f"{y}Q{q}", 0)) for y in (2024, 2025, 2026) for q in (1, 2, 3, 4)]


def st_chart(c):
    c.heading("Releases slowed after mid-2025", "@tevm/cli versions published to npm, per quarter")
    base, unit = 520, 21
    for v in (5, 10, 15):
        c.line([(100, base - v * unit), (1224, base - v * unit)], LINE, 1)
        c.text(88, base - v * unit + 6, str(v), 18, fill=MUTED, anchor="rs")
    for i, (q, n) in enumerate(quarters()):
        x = 116 + i * 93
        recent = q >= "2025Q3"
        grow = c.p(1 if recent else 0, 0.3 + 0.12 * (i % 6))
        if n and grow > 0:
            c.d.rectangle((x, base - round(n * unit * grow), x + 62, base), fill=RED if recent else BLUE)
        if grow >= 1:
            c.text(x + 31, base - n * unit - 9, str(n), 21, "bold", INK, anchor="ms")
        c.text(x + 31, base + 26, q[4:], 18, fill=MUTED, anchor="ms")
        if q.endswith("Q1"):
            c.text(x, base + 54, q[:4], 20, "bold")
    c.line([(100, base), (1224, base)], INK, 2)


def st_gap(c):
    c.heading("What each install gives you", "Version and command name, by route")
    c.text(88, 176, "Route", 20, fill=MUTED)
    c.text(520, 176, "Version", 20, fill=MUTED)
    c.text(850, 176, "Command it installs", 20, fill=MUTED)
    rows = [("npm install @tevm/cli", CLI["latestTag"], 0, RED), ("npm install @tevm/cli@rc", CLI["newest"], 1, RED),
            ("Build from source", {"version": SOURCE["sourceVersion"], "date": SOURCE["commitDate"], "bin": {"tevm": 1}}, 2, GREEN)]
    for i, (route, info, cue, col) in enumerate(rows):
        y = 196 + 116 * i
        with c.show(cue, 0.3):
            c.rect(56, y, 1224, y + 98)
            c.text(88, y + 60, route, 23, "mono", right=510)
            c.text(520, y + 50, info["version"], 25, "monob", right=840)
            c.text(520, y + 78, nice(info["date"]), 18, fill=MUTED)
            c.text(850, y + 60, next(iter(info["bin"])), 28, "monob", col)


def st_compete(c):
    c.heading("Release dates against its neighbours", "Latest non-nightly npm publish of each package")
    items = [("hardhat", "hardhat", "latestTag"), ("tevm-run", "tevm-run", "newest"), ("@tevm/cli", "@tevm/cli", "newest"),
             ("forge (Foundry)", "@foundry-rs/forge", "latestTag"), ("ganache", "ganache", "latestTag")]
    start, end = datetime.date(2023, 10, 1), datetime.date(2026, 12, 31)

    def px(d):
        return 330 + (d - start).days / (end - start).days * 700

    for y in (2024, 2025, 2026):
        x = px(datetime.date(y, 1, 1))
        c.line([(x, 160), (x, 548)], LINE, 1)
        c.text(x, 574, str(y), 19, fill=MUTED, anchor="ms")
    for i, (label, key, field) in enumerate(items):
        info = NPM[key][field]
        x, y = px(datetime.date.fromisoformat(info["date"])), 192 + 78 * i
        ours = "tevm" in key
        cue = 1 if key == "@foundry-rs/forge" else 0
        with c.show(cue, 0.2 + 0.25 * i):
            col = BLUE if ours else INK
            c.text(56, y + 7, label, 23, "bold" if ours else "sans", col)
            c.line([(330, y), (x, y)], LINE, 3)
            c.dot(x, y, 10, col)
            c.text(x + 20, y - 4, info["version"], 18, "mono", col)
            c.text(x + 20, y + 18, nice(info["date"]), 17, fill=MUTED)


def st_differ(c):
    c.heading("Where it differs", "From the sessions guide")
    for i, x in enumerate((56, 476, 896)):
        with c.show(0, 0.3 + 0.7 * i):
            c.rect(x, 180, x + 328, 330, WHITE, BLUE)
            c.text(x + 24, 224, f"Process {i + 1}", 20, fill=MUTED)
            c.text(x + 24, 264, ["set-account", "set-code", "get-account"][i], 25, "monob", BLUE)
            c.text(x + 24, 304, "starts an EVM, then exits", 20)
            c.arrow(x + 130, 432, x + 130, 342)
            c.arrow(x + 198, 338, x + 198, 430)
            c.text(x + 116, 394, "load", 18, fill=MUTED, anchor="rs")
            c.text(x + 212, 394, "save", 18, fill=MUTED)
    with c.show(0, 2.4):
        c.rect(56, 442, 1224, 540, INK)
        c.text(88, 500, "~/.tevm/sessions/<name>.json", 25, "mono", WHITE)
        c.text(1192, 500, "accounts, storage, block height", 22, fill="#C9D4EA", anchor="rs")


def st_missing(c):
    c.heading("Not available for this video", "GitHub API access and the npm download API were refused")
    items = ["GitHub stars", "Forks", "Contributors", "Issues and pull requests", "npm downloads", "Production users"]
    for i, s in enumerate(items):
        x, y = 56 + 594 * (i % 2), 176 + 106 * (i // 2)
        with c.show(0, 0.3 + 0.35 * i):
            c.rect(x, y, x + 574, y + 88, WHITE, LINE)
            c.text(x + 28, y + 54, s, 26)
            c.text(x + 546, y + 54, "no figure", 22, "mono", RED, anchor="rs")
    with c.show(1):
        c.text(56, 552, "Adoption and growth: unknown", 28, "bold", RED)


def st_end(c):
    c.heading("What to watch on npm", "All three were still open on " + nice(REG["retrieved"]))
    for i, (a, b) in enumerate([("Version 1.0.0", "is published"), ("The latest tag", f"moves off {CLI['latestTag']['version']}"),
                                ("The install", "provides a command named tevm")]):
        y = 176 + 122 * i
        with c.show(0, 0.4 + 1.3 * i):
            c.rect(56, y, 1224, y + 100)
            c.d.rectangle((88, y + 32, 124, y + 68), outline=BLUE, width=4)
            c.text(156, y + 61, a, 30, "bold")
            c.text(440, y + 61, b, 28)


STATE = [
    Scene("title", [f"The tevm-cli source says {SOURCE['sourceVersion']}. On npm, the newest version is still a release candidate.",
                    f"This is where the project stood on {nice(REG['retrieved'])}."], st_title),
    Scene("who", ["The tool runs a full Ethereum virtual machine inside a single command, with no node to manage.",
                  "Its docs aim it at shell users, CI jobs and agents. How many people use it is not known here."], st_who),
    Scene("releases", [f"npm lists {CLI['publishedVersions']} published versions since January 2024, with a peak of 15 in one quarter.",
                       "Since July 2025 there have been two. This chart counts releases, not users."], st_chart),
    Scene("install", ["A plain npm install gives you version 0.0.0 from 2024. Its command is create-tevm-app.",
                      "The release candidate installs a command named cli.",
                      "No published version installs one named tevm. For that, you build from source."], st_gap),
    Scene("neighbours", ["Compare Hardhat and Foundry, two established Ethereum toolkits. Hardhat's last release was this month.",
                         "Foundry's forge package last had a stable release in May. These are npm dates only."], st_compete),
    Scene("difference", ["tevm-cli keeps no server running. Each command starts its own EVM, and a file carries the state."], st_differ),
    Scene("missing", ["Stars, forks, contributors, issues and downloads could not be read here, so none are shown.",
                      "This video can't tell you whether adoption is growing."], st_missing),
    Scene("end", ["Three things to watch: 1.0.0 on npm, a latest tag that points to it, and a command named tevm."], st_end),
]

# ---------------------------------------------------------------- product


def pr_title(c):
    c.heading("Put a contract into a known state", "A tutorial, run for real against the source build")
    with c.show(0, 0.3):
        c.rect(56, 190, 500, 450, WHITE, LINE)
        c.text(88, 240, "Counter.number", 24, "mono", MUTED)
        c.text(278, 390, "0", 120, "monob", MUTED, anchor="ms")
    c.arrow(530, 320, 734, 320, BLUE, 5, c.p(0, 1.2))
    with c.show(0, 1.6):
        c.text(632, 296, "one command", 20, fill=BLUE, anchor="ms")
        c.rect(764, 190, 1224, 450, PALE_GREEN, GREEN)
        c.text(796, 240, "Counter.number", 24, "mono", GREEN)
        c.text(994, 390, "41", 120, "monob", GREEN, anchor="ms")
    with c.show(1):
        c.text(56, 520, "Then read it back from a separate process.", 26)


def pr_build(c):
    c.heading("Build the CLI", "Run from a checkout of evmts/tevm-cli")
    c.term(56, 160, [
        ("cmd", "pnpm install --filter tevm-cli --filter @tevm/cli", 0, 0.3),
        ("cmd", "pnpm --filter @tevm/cli build", 0, 1.5),
        ("cmd", 'alias tevm="node $PWD/packages/tevm-cli/dist/cli.js"', 1, 0.1),
        ("cmd", "tevm --version", 1, 1.2),
        ("good", STEPS["version"]["stdout"], 1, 2.1)], 1224, 22)
    with c.show(0, 0.5):
        c.text(56, 450, "Needs", 22, "bold")
        c.text(140, 450, "Node ^24.24.0 or ^26.15.1, and pnpm 12", 22)
    with c.show(1, 2.3):
        c.text(56, 500, "The version should match the one in the repository.", 22, fill=MUTED)


COUNTER = ["contract Counter {", "  uint256 public number;", "", "  function setNumber(uint256 newNumber) public {",
           "    number = newNumber;", "  }", "", "  function increment() public {", "    number++;", "  }", "}"]


def pr_compile(c):
    c.heading("Input: a small contract")
    with c.show(0, 0.3):
        c.code(56, 116, COUNTER, 640, 18, title="counter/src/Counter.sol", hot=(1,) if c.p(0, 2) > 0 else ())
    c.term(664, 116, [
        ("cmd", "tevm create counter --json", 0, 0.2),
        ("good", '"ok": true', 0, 1.1),
        ("cmd", "cd counter", 0, 1.8),
        ("cmd", "tevm compile --json", 1, 0.2),
        ("good", '"ok": true', 1, 1.1),
        ("out", f'"{result("compile")["artifacts"][0]}"', 1, 1.3)], 1224, 19)
    with c.show(1, 2.0):
        c.para(664, 420, "From that artifact, save the abi field as abi.json and the bytecode field as code.txt.", 550, 22)


def pr_deploy(c):
    c.heading("Create a session, then deploy into it")
    c.term(56, 120, [
        ("cmd", "tevm session demo --local --json", 0, 0.3),
        ("good", '"ok": true', 0, 1.2),
        ("out", f'"blockNumber": "{result("session")["blockNumber"]}"', 0, 1.4),
        ("cmd", 'tevm deploy --bytecode "$(cat code.txt)" --session demo --json', 1, 0.2),
        ("good", '"ok": true', 1, 1.1),
        ("out", f'"totalGasSpent": "{result("deploy")["totalGasSpent"]}"', 1, 1.3),
        ("note", f'"createdAddress": "{ADDRESS}"', 1, 1.5),
        ("cmd", f"A={ADDRESS}", 1, 2.4)], 1224, 20)
    with c.show(1, 2.6):
        c.text(56, 440, "Outputs are trimmed to the fields that matter here.", 20, fill=MUTED)


def pr_set(c):
    c.heading("Read, override, read again")
    read = "tevm read-contract --address $A --abi abi.json --function-name number"
    c.term(56, 120, [
        ("cmd", read + " …", 0, 0.2),
        ("note", f'"result": "{result("read_before")}"', 0, 1.1),
        ("cmd", "tevm set-storage-at --address $A --index 0x0 --value 41 …", 1, 0.2),
        ("good", '"ok": true', 1, 1.1),
        ("cmd", read + " …", 2, 0.2),
        ("good", f'"result": "{result("read_after")}"', 2, 1.1)], 1224, 20)
    with c.show(0, 0.5):
        c.text(56, 366, "… is --session demo --json", 20, "mono", MUTED)
    with c.show(1, 0.6):
        c.rect(56, 420, 620, 540, WHITE, LINE)
        c.text(84, 464, f"Counter at {SHORT}", 20, "mono", MUTED)
        c.text(84, 512, "slot 0x0", 26, "mono")
        v = "41" if c.p(1, 1.4) > 0 else "0"
        c.text(590, 512, v, 34, "monob", GREEN if v == "41" else MUTED, anchor="rs")
    with c.show(2, 1.2):
        c.text(660, 492, "Same answer in a new process", 24, "bold", GREEN)


def pr_check(c):
    c.heading("How to tell it worked")
    c.term(56, 116, [
        ("cmd", "tevm call --to $A --data 0x8381f58a --trace --abi abi.json --session demo --run", 0, 0.2),
        ("good", STEPS["trace"]["stdout"], 0, 1.2)], 1224, 19)
    with c.show(0, 1.8):
        c.text(56, 240, "0x8381f58a is the selector for number().", 20, fill=MUTED)
    err = json.loads(STEPS["missing"]["stdout"])["error"]["message"]
    with c.show(1):
        c.term(56, 290, [
            ("cmd", "tevm get-block-number --session nope --json", 1, 0.3),
            ("bad", '"ok": false', 1, 1.2),
            ("bad", '"' + err.replace('"', '\\"') + '"', 1, 1.3),
            ("cmd", "echo $?", 1, 2.0),
            ("bad", str(STEPS["missing"]["exit"]), 1, 2.6)], 1224, 19)
    with c.show(1, 2.8):
        c.text(56, 520, "Scripts should test both: the ok field and the exit code.", 22)


def pr_trap(c):
    c.heading("One trap: transactions are not mined for you")
    c.term(56, 120, [
        ("cmd", "tevm contract --to $A --abi abi.json --function-name setNumber \\", 0, 0.2),
        ("more", "    --args '[7]' --create-transaction always --session demo --json", 0, 0.9),
        ("good", '"ok": true', 0, 1.7),
        ("out", f'"txHash": "{result("tx")["txHash"][:22]}…"', 0, 1.9),
        ("cmd", "tevm read-contract … --function-name number …", 1, 0.2),
        ("bad", f'"result": "{result("read_after_tx")}"', 1, 1.1)], 1224, 20)
    with c.show(1, 1.6):
        c.rect(56, 380, 1224, 548, PALE_RED, RED)
        c.text(88, 426, f"Still {result('read_after_tx')}, and block height is still {result('height_after_tx')}.", 26, "bold", RED)
        c.para(88, 470, "To set state across commands, use set-storage-at as above. To mine transactions, "
               "keep one chain alive with tevm serve.", 1100, 23)


def pr_end(c):
    c.heading("The whole path")
    names = [("create", "Counter.sol"), ("compile", "ABI, bytecode"), ("session", "demo.json"), ("deploy", SHORT),
             ("set-storage-at", "slot 0 = 41"), ("read-contract", '"41"')]
    for i, (cmd, out) in enumerate(names):
        x, y = 56 + 396 * (i % 3), 160 + 190 * (i // 3)
        with c.show(0, 0.3 + 0.55 * i):
            last = i == 5
            c.rect(x, y, x + 376, y + 150, PALE_GREEN if last else WHITE, GREEN if last else LINE)
            c.text(x + 24, y + 42, str(i + 1), 20, "bold", MUTED)
            c.text(x + 24, y + 84, cmd, 26, "monob", GREEN if last else BLUE)
            c.text(x + 24, y + 122, out, 21, "mono", INK)


PRODUCT = [
    Scene("title", ["Goal: set a contract's stored number to 41 with one command.",
                    "Then prove it stuck, by reading it from a separate process."], pr_title),
    Scene("build", ["Build from source first. npm does not have this version yet.",
                    "Point an alias at the built file, and check that it answers 1.0.0."], pr_build),
    Scene("compile", ["tevm create writes a starter contract. Its number lives in storage slot 0.",
                      "tevm compile turns the contract into an artifact with an ABI and bytecode."], pr_compile),
    Scene("deploy", ["Create a session named demo. It is a file that carries state between commands.",
                     "Deploy the bytecode into that session, and keep the address it returns."], pr_deploy),
    Scene("override", ["Read the number. A fresh counter says 0.", "Now write 41 straight into slot 0.",
                       "Read it again. This is a new process, and the answer is 41."], pr_set),
    Scene("check", ["For more detail, trace the call. You see the function, its result and the gas it used.",
                    "Failures are just as clear. A missing session returns ok false and exit code 1."], pr_check),
    Scene("trap", ["Watch out: sending setNumber(7) as a transaction returns ok and a hash.",
                   "But no block is mined before the process exits, so the next read is still 41."], pr_trap),
    Scene("end", ["Six commands, from a contract file to a known state you can check. No node left running."], pr_end),
]

# ---------------------------------------------------------------- engineering

STAGES = ["parse", "route", "load", "replay", "run", "save", "print"]


def strip(c, active, y=112):
    for i, s in enumerate(STAGES):
        x = 56 + 168 * i
        on = i == active
        c.rect(x, y, x + 152, y + 38, BLUE if on else WHITE, BLUE if on else LINE, 6)
        c.text(x + 76, y + 26, s, 19, "bold" if on else "sans", WHITE if on else MUTED, anchor="ms")


def excerpt(c, key, x, y, x1, size=19, hot=(), dedent=True):
    e = EX[key]
    lines = e["lines"]
    if dedent:
        n = min(len(s) - len(s.lstrip("\t")) for s in lines if s.strip())
        lines = [s[n:] for s in lines]
    return c.code(x, y, lines, x1, size, e["firstLine"], title=e["path"].replace("packages/tevm-cli/", ""), hot=hot)


def en_title(c):
    c.heading("How a command remembers", "One request, traced through the source of tevm-cli")
    with c.show(0, 0.2):
        c.rect(56, 160, 1224, 226, INK)
        c.text(80, 202, "tevm set-storage-at --address $A --index 0x0 --value 41 --session demo --json", 21, "mono", WHITE)
    parts = [("parse", "cli.tsx"), ("route", "Pastel"), ("load", "readSession"), ("replay", "tevmMine"),
             ("run", "tevmSetAccount"), ("save", "writeSession"), ("print", "RawOutput")]
    for i, (s, who) in enumerate(parts):
        x = 56 + 168 * i
        with c.show(1, 0.2 + 0.3 * i):
            c.rect(x, 300, x + 152, 400, WHITE, BLUE)
            c.text(x + 76, 342, s, 24, "bold", BLUE, anchor="ms")
            c.text(x + 76, 376, who, 15, "mono", INK, anchor="ms")
    with c.show(1, 2.5):
        c.rect(392, 480, 1048, 560, PALE_BLUE, BLUE)
        c.text(720, 530, "sessions/demo.json", 25, "monob", BLUE, anchor="ms")
        c.arrow(468, 476, 468, 412, BLUE)
        c.arrow(972, 404, 972, 468, BLUE)


def en_parse(c):
    c.heading("Shared flags come off first")
    strip(c, 0 if c.p(1) <= 0 else 1)
    with c.show(0, 0.3):
        excerpt(c, "argv", 56, 176, 716, 19, (5, 6))
    with c.show(0, 1.4):
        c.text(752, 206, "Taken out", 22, "bold", BLUE)
        c.text(752, 244, "--session demo", 21, "mono")
        c.text(752, 276, "--json", 21, "mono")
    with c.show(1, 0.2):
        c.text(752, 336, "Carried as", 22, "bold", BLUE)
        c.text(752, 374, "TEVM_SESSION=demo", 21, "mono")
        c.text(752, 406, "TEVM_JSON=true", 21, "mono")
    with c.show(1, 1.4):
        c.text(752, 466, "Left for Pastel to route", 22, "bold", BLUE)
        c.text(752, 504, "set-storage-at --address …", 21, "mono")
        c.text(752, 536, "commands/setStorageAt.tsx", 21, "mono", MUTED)


def en_load(c):
    c.heading("A blank EVM, then the saved accounts")
    strip(c, 2)
    with c.show(0, 0.3):
        excerpt(c, "load", 56, 176, 1060, 20, (1,))
    y = 474
    with c.show(0, 0.6):
        c.rect(56, y - 34, 386, y + 66, PALE_BLUE, BLUE)
        c.text(80, y + 6, "demo.json", 24, "monob", BLUE)
        c.text(80, y + 40, "accounts and storage", 20)
    c.arrow(406, y + 16, 560, y + 16, BLUE, 4, c.p(0, 1.6))
    with c.show(0, 2.0):
        c.rect(580, y - 34, 910, y + 66, WHITE, BLUE)
        c.text(604, y + 6, "memory client", 24, "monob", BLUE)
        c.text(604, y + 40, "new in every process", 20)


def en_pad(c):
    c.heading("Short on disk, 32 bytes in the EVM")
    strip(c, 2)
    with c.show(0, 0.3):
        excerpt(c, "pad", 56, 176, 1224, 18, (2,))
    with c.show(0, 1.0):
        c.text(56, 436, "On disk", 22, "bold")
        c.text(200, 436, SLOT_ON_DISK, 26, "monob", BLUE)
        c.text(290, 436, "which is 41", 21, fill=MUTED)
    digits = SLOT_ON_DISK[2:].rjust(64, "0")
    n = 32 - round(31 * c.p(1, 0.3, 1.6))
    with c.show(1, 0.1):
        c.text(56, 484, "Loaded", 22, "bold")
        for i in range(32):
            x = 56 + 36.5 * i
            real = i == 31
            if i >= n - 1:
                c.rect(x, 504, x + 33, 546, BLUE if real else WHITE, BLUE if real else LINE, 4)
                c.text(x + 16.5, 532, digits[2 * i:2 * i + 2], 17, "monob" if real else "mono", WHITE if real else MUTED, anchor="ms")
    with c.show(1, 2.0):
        c.text(56, 582, "One box is one byte.", 19, fill=MUTED)


def en_replay(c):
    c.heading("Block height is mined back, not loaded")
    strip(c, 3)
    with c.show(0, 0.3):
        excerpt(c, "replay", 56, 166, 1010, 19)
    x0, x1, y0, y1 = 130, 860, 552, 312
    top = max(max(r["samplesMs"]) for r in HEIGHT["rows"])
    unit = next(u for u in (250, 500, 1000, 2000, 5000) if top / u <= 5)
    ymax = unit * (int(top / unit) + 1)

    def pt(h, ms):
        return x0 + h / TOP * (x1 - x0), y0 - ms / ymax * (y0 - y1)

    with c.show(1, 0.1):
        c.text(56, 288, "Seconds for get-block-number, start to exit", 20, "bold")
        for ms in range(0, ymax + 1, unit):
            y = pt(0, ms)[1]
            c.line([(x0, y), (x1, y)], LINE, 1)
            c.text(x0 - 12, y + 6, f"{ms / 1000:g}", 17, fill=MUTED, anchor="rs")
        for r in HEIGHT["rows"]:
            c.text(pt(r["height"], 0)[0], y0 + 24, f"{r['height']:,}", 17, fill=MUTED, anchor="ms")
        c.text(x1 + 40, y0 + 24, "saved block height", 17, fill=MUTED)
    done = c.p(1, 0.6, 2.0)
    pts = [pt(r["height"], r["medianMs"]) for r in HEIGHT["rows"]]
    seen = [p for p in pts if p[0] <= x0 + done * (x1 - x0) + 0.5]
    if done > 0:
        if len(seen) > 1:
            c.line(seen, BLUE, 4)
        for r in HEIGHT["rows"][: len(seen)]:
            for ms in r["samplesMs"]:
                c.dot(*pt(r["height"], ms), 3, MUTED)
        for p in seen:
            c.dot(*p, 7, BLUE)
    with c.show(1, 2.6):
        c.text(900, 340, f"{ROWS[TOP] / 1000:.1f} s", 44, "bold", BLUE)
        c.text(900, 372, f"at height {TOP:,}", 20)
        c.text(900, 440, f"{ROWS[0] / 1000:.1f} s", 44, "bold", INK)
        c.text(900, 472, "at height 0", 20)
        c.text(900, 520, f"Median of {HEIGHT['reps']} runs, shared machine", 18, fill=MUTED)


def en_run(c):
    c.heading("The command itself is small")
    strip(c, 4)
    with c.show(0, 0.3):
        excerpt(c, "edit", 56, 190, 1020, 21, (1, 3, 4))
    with c.show(0, 1.5):
        c.text(56, 556, "useAction.tsx does the loading, saving and printing around it.", 24)


def en_save(c):
    c.heading("Dump everything, then swap the file")
    strip(c, 5)
    with c.show(0, 0.3):
        excerpt(c, "dump", 56, 166, 1224, 18, (1,))
    with c.show(0, 1.3):
        excerpt(c, "write", 56, 320, 1224, 18, (2,))
    with c.show(1, 0.2):
        c.rect(56, 496, 470, 576, WHITE, LINE)
        c.text(80, 544, "demo.json.<pid>.tmp", 23, "mono")
    c.arrow(490, 536, 690, 536, GREEN, 4, c.p(1, 0.9))
    with c.show(1, 1.0):
        c.text(590, 520, "rename", 20, "bold", GREEN, anchor="ms")
        c.rect(714, 496, 1100, 576, PALE_GREEN, GREEN)
        c.text(738, 544, "demo.json", 23, "monob", GREEN)


def en_lost(c):
    c.heading("What crosses to the next process")
    strip(c, 5)
    cols = [(56, "Kept in the session file", GREEN, PALE_GREEN, ["Accounts and balances", "Contract code", "Storage slots", "Block height, as a number"], 0),
            (650, "Gone when the process exits", RED, PALE_RED, ["Unmined transactions", "Receipts", "Logs"], 1)]
    for x, title, col, pale, items, cue in cols:
        with c.show(cue, 0.2):
            c.rect(x, 184, x + 574, 566, pale, col)
            c.text(x + 32, 236, title, 27, "bold", col)
        for i, s in enumerate(items):
            with c.show(cue, 0.6 + 0.35 * i):
                c.text(x + 32, 304 + 62 * i, s, 26)


def en_end(c):
    c.heading("One JSON envelope out, one file left behind")
    strip(c, 6)
    with c.show(0, 0.3):
        c.code(56, 182, STEPS["set"]["stdout"].split("\n"), 600, 22, title="set-storage-at, stdout")
    with c.show(1, 0.2):
        c.code(640, 182, STEPS["read_after"]["stdout"].split("\n"), 1224, 22, title="read-contract, next process", hot=(3,))
    with c.show(1, 1.4):
        c.text(56, 520, "The file is the memory.", 34, "bold", BLUE)


ENGINEERING = [
    Scene("title", ["This command starts an EVM, changes one storage slot, and exits.",
                    "So how does the next command know? Follow the request through seven stages."], en_title),
    Scene("parse", ["cli.tsx takes --session and --json out of the arguments, so every command accepts them.",
                    "They travel on as environment variables. Pastel picks the command from what is left."], en_parse),
    Scene("load", ["useAction starts a blank in-memory EVM, then loads the session's saved accounts into it."], en_load),
    Scene("pad", ["Storage words are saved without leading zeros. Here, 41 is just 0x29.",
                  "The loader wants raw bytes, so each word is padded to 32 bytes first."], en_pad),
    Scene("replay", ["The saved height is a number. To get back to it, the CLI mines that many empty blocks.",
                     f"That adds up on every command. This one takes {ROWS[0] / 1000:.1f} seconds at height 0, "
                     f"and {ROWS[TOP] / 1000:.1f} at {TOP:,}."], en_replay),
    Scene("run", ["Only now does the command's own code run. It sets one slot on one account."], en_run),
    Scene("save", ["Afterwards, useAction dumps the state, and writeSession puts it in a temporary file.",
                   "A rename then swaps it in, so a crash while writing leaves the old session intact."], en_save),
    Scene("boundary", ["The session file keeps accounts, code, storage and the block height.",
                       "It does not keep unmined transactions, receipts or logs."], en_lost),
    Scene("end", ["The result is printed as one JSON envelope, and the process ends.",
                  "The next command loads the same file, and reads 41."], en_end),
]

VIDEOS = {"state": STATE, "product": PRODUCT, "engineering": ENGINEERING}
