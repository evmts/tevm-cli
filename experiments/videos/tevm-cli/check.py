"""Check the bundle and, when given, the rendered files.

usage: python3 check.py [--media DIR] [--source REPO]
Without options it checks timing, captions, layout and data. --media adds the MP4 and VTT
checks (needs ffmpeg and ffprobe). --source compares the code shown with a checkout.
"""

import argparse
import json
import pathlib
import re
import subprocess
import sys

from PIL import Image, ImageChops, ImageStat

import videos
from kit import FPS, H, W
from render import cues, frame_at, vtt

failures = []


def check(ok, what):
    print(("ok    " if ok else "FAIL  ") + what)
    if not ok:
        failures.append(what)


def overlaps(boxes):
    hits = []
    for i, (a, s) in enumerate(boxes):
        for b, r in boxes[i + 1:]:
            if min(a[2], b[2]) - max(a[0], b[0]) > 1 and min(a[3], b[3]) - max(a[1], b[1]) > 1:
                hits.append(f"{s!r} / {r!r}")
    return hits


def check_scenes(name, scenes):
    timed = list(cues(scenes))
    total = timed[-1][1]
    check(45 <= total <= 90, f"{name}: runs {total:.2f} s, inside 45-90 s")
    check(all(abs(a[1] - b[0]) < 1e-9 for a, b in zip(timed, timed[1:])) and timed[0][0] == 0, f"{name}: captions cover every second")
    rate = max(len(t) / (b - a) for a, b, _, _, t in timed)
    check(rate <= 17, f"{name}: fastest caption is {rate:.1f} characters a second (limit 17)")
    saved = videos.DATA.parent / "captions" / f"{name}.vtt"
    check(saved.read_text() == vtt(scenes), f"{name}: captions/{name}.vtt is current")
    # Drawing raises LayoutError when text leaves its area, so sampling frames is the clipping test.
    bad, samples = [], range(0, round(total * FPS), 8)
    for i in samples:
        bad += overlaps(frame_at(name, i).boxes)
    check(not bad, f"{name}: no clipped or overlapping text in {len(samples)} sampled frames {sorted(set(bad))[:3] or ''}")


def check_data():
    steps = videos.STEPS
    check(videos.result("read_before") == "0" and videos.result("read_after") == "41", "transcript: 0 before the override, 41 after")
    check(videos.result("read_after_tx") == "41" and videos.result("height_after_tx") == "0", "transcript: unmined transaction left no trace")
    check(steps["missing"]["exit"] == 1 and all(s["exit"] == 0 for k, s in steps.items() if k != "missing"), "transcript: exit codes")
    check(steps["version"]["stdout"] == videos.SOURCE["sourceVersion"], "transcript: CLI version matches the source version")
    cli = videos.CLI
    counts = cli["versionsPerQuarter"]
    check(sum(counts.values()) == cli["publishedVersions"], "registry: quarterly counts add up")
    check(max(counts.values()) == 15 and sum(n for q, n in counts.items() if q >= "2025Q3") == 2, "registry: peak and recent counts match the captions")
    check(not cli["has1.0.0"] and "tevm" not in cli["binaryNames"], "registry: no 1.0.0, and no published binary named tevm")
    npm = videos.NPM
    check(videos.REG["retrieved"][:7] == npm["hardhat"]["latestTag"]["date"][:7] and npm["@foundry-rs/forge"]["latestTag"]["date"][5:7] == "05",
          "registry: Hardhat and Foundry months match the captions")
    for r in videos.HEIGHT["rows"]:
        s = sorted(r["samplesMs"])
        check(len(s) == videos.HEIGHT["reps"] and r["medianMs"] == s[len(s) // 2], f"timing: median at height {r['height']} matches its {len(s)} samples")


def check_source(root):
    for key, e in videos.EX.items():
        lines = (root / e["path"]).read_text().split("\n")
        at = e["firstLine"] - 1
        check(lines[at:at + len(e["lines"])] == e["lines"], f"source: excerpt {key} matches {e['path']}:{e['firstLine']}")
    template = (root / "packages/tevm-cli/src/commands/create.tsx").read_text()
    check("\n".join(videos.COUNTER) in template.replace("    ", "  "), "source: Counter.sol matches the create template")
    version = json.loads((root / "packages/tevm-cli/package.json").read_text())["version"]
    check(version == videos.SOURCE["sourceVersion"], "source: package version")


def run(*cmd):
    return subprocess.run(cmd, capture_output=True, check=True).stdout


def check_media(folder, name, scenes):
    mp4 = folder / f"{name}.mp4"
    total = sum(s.duration for s in scenes)
    info = json.loads(run("ffprobe", "-v", "error", "-count_frames", "-show_streams", "-show_format", "-of", "json", str(mp4)))
    kinds = [s["codec_type"] for s in info["streams"]]
    check(kinds.count("video") == 1 and "audio" not in kinds, f"{name}.mp4: one video stream, no audio ({', '.join(kinds)})")
    check("subtitle" in kinds, f"{name}.mp4: has a caption track")
    v = next(s for s in info["streams"] if s["codec_type"] == "video")
    check((v["width"], v["height"], v["r_frame_rate"], v["pix_fmt"]) == (W, H, f"{FPS}/1", "yuv420p"), f"{name}.mp4: {W}x{H}, {FPS} fps, yuv420p")
    check(int(v["nb_read_frames"]) == round(total * FPS), f"{name}.mp4: all {v['nb_read_frames']} frames decode")
    check(abs(float(info["format"]["duration"]) - total) < 0.1, f"{name}.mp4: lasts {float(info['format']['duration']):.2f} s")
    text = (folder / f"{name}.vtt").read_text()
    check(text == vtt(scenes) and len(re.findall(" --> ", text)) == len(list(cues(scenes))), f"{name}.vtt: matches the scenes")
    soft = run("ffmpeg", "-v", "error", "-i", str(mp4), "-map", "0:s:0", "-f", "webvtt", "-").decode()
    check(all(t in soft for *_, t in cues(scenes)), f"{name}.mp4: caption track has every caption")
    worst = 0.0
    for a, b, *_ in cues(scenes):
        i = round((a + b) / 2 * FPS)
        raw = run("ffmpeg", "-v", "error", "-threads", "1", "-ss", f"{(i - 0.5) / FPS:.4f}", "-i", str(mp4), "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-")
        got = Image.frombytes("RGB", (W, H), raw)
        worst = max(worst, *ImageStat.Stat(ImageChops.difference(got, frame_at(name, i).img)).mean)
    check(worst < 3, f"{name}.mp4: a frame in every caption matches the source drawing (worst mean difference {worst:.2f} of 255)")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--media", type=pathlib.Path)
    ap.add_argument("--source", type=pathlib.Path)
    args = ap.parse_args()
    check_data()
    for name, scenes in videos.VIDEOS.items():
        check_scenes(name, scenes)
        if args.media:
            check_media(args.media, name, scenes)
    if args.source:
        check_source(args.source)
    print(f"{len(failures)} failed")
    sys.exit(bool(failures))


if __name__ == "__main__":
    main()
