"""Render the videos: python3 render.py [state product engineering] --out DIR [--stills]

Writes <name>.mp4 (captions burned in, plus an off-by-default text track) and <name>.vtt.
--stills writes PNG previews instead: the end of every caption.
"""

import argparse
import pathlib
import subprocess

from kit import FPS, H, W, render_frame
from videos import VIDEOS


def cues(scenes):
    """Yield (start, end, scene, scene_start, text) for every caption, back to back."""
    at = 0.0
    for scene in scenes:
        start = at
        for text, length in zip(scene.captions, scene.lengths, strict=True):
            yield at, at + length, scene, start, text
            at += length


def stamp(s):
    ms = round(s * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02}.{ms % 1000:03}"


def vtt(scenes):
    blocks = [f"{i}\n{stamp(a)} --> {stamp(b)}\n{text}\n" for i, (a, b, _, _, text) in enumerate(cues(scenes), 1)]
    return "WEBVTT\n\n" + "\n".join(blocks)


def frame_at(name, index):
    """The frame `index` of video `name`, as a kit.Canvas."""
    scenes = VIDEOS[name]
    t = index / FPS
    total = sum(s.duration for s in scenes)
    for _, end, scene, start, text in cues(scenes):
        if t < end - 1e-6:
            return render_frame(scene, t - start, name, t / total, text)
    raise IndexError(index)


def render(name, out):
    scenes = VIDEOS[name]
    captions = out / f"{name}.vtt"
    captions.write_text(vtt(scenes))
    frames = round(sum(s.duration for s in scenes) * FPS)
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-i", str(captions), "-map", "0:v", "-map", "1:s", "-an", "-c:v", "libx264", "-preset", "medium",
           "-crf", "18", "-pix_fmt", "yuv420p", "-threads", "1", "-c:s", "mov_text", "-disposition:s:0", "0",
           "-metadata:s:s:0", "language=eng", "-movflags", "+faststart", str(out / f"{name}.mp4")]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as ff:
        for i in range(frames):
            ff.stdin.write(frame_at(name, i).img.tobytes())
        ff.stdin.close()
        if ff.wait():
            raise SystemExit(f"ffmpeg failed on {name}")
    print(f"{name}: {frames} frames, {frames / FPS:.2f} s")


def stills(name, out):
    for i, (_, end, scene, _, _) in enumerate(cues(VIDEOS[name])):
        frame_at(name, round(end * FPS) - 1).img.save(out / f"{name}-{i:02}-{scene.name}.png")


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("names", nargs="*", metavar="name")
    ap.add_argument("--out", required=True, type=pathlib.Path)
    ap.add_argument("--stills", action="store_true")
    args = ap.parse_args()
    if unknown := set(args.names) - set(VIDEOS):
        ap.error(f"unknown video: {', '.join(sorted(unknown))}")
    args.out.mkdir(parents=True, exist_ok=True)
    for name in args.names or VIDEOS:
        (stills if args.stills else render)(name, args.out)


if __name__ == "__main__":
    main()
