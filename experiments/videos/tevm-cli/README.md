# tevm-cli videos

Three short silent videos about `evmts/tevm-cli` at commit `fa12fb25f6a25bf7e63bfbf269156fcfd84c3a32`.

| Video | Story |
| --- | --- |
| `state` | The source says 1.0.0, but npm does not have it. What each install gives you, and which figures are missing. |
| `product` | Set a contract's stored number to 41, then read it back from another process. |
| `engineering` | One `set-storage-at` request, traced from the arguments to the session file. |

The videos are 1280x720 at 24 fps, with no audio. Captions are drawn into the picture. The same text is in an
off-by-default caption track and in a `.vtt` file beside each MP4.

## Render

You need Python 3, Pillow, ffmpeg with libx264, and the Liberation and JetBrains Mono fonts under
`/usr/share/fonts/truetype` (change `FACES` in `kit.py` if yours are elsewhere). This version was made with
Python 3.13, Pillow 13.0.0 and ffmpeg 6.1.1.

```sh
python3 render.py --out /tmp/tevm-videos             # all three; add a name to render one
python3 render.py --out /tmp/tevm-stills --stills    # PNG previews only
python3 check.py --media /tmp/tevm-videos --source ../../..
```

Rendering uses one ffmpeg thread. MP4 files are not committed.

## Files

- `videos.py`: scenes and captions. A caption's length sets how long it stays up.
- `kit.py`: drawing, timing and layout checks. Text that leaves its area stops the render.
- `render.py`, `check.py`: rendering and checks.
- `captions/`: a copy of each `.vtt`. After you change a caption, render again and copy the new files here.
- `data/`: everything the videos quote. See [SOURCES.md](./SOURCES.md).

## Refresh the data

Build the CLI first, with Node `^24.24.0 || ^26.15.1`. Each command overwrites a file in `data/`.

```sh
python3 collect_registry.py
mkdir /tmp/tutorial && ./tutorial.sh ../../../packages/tevm-cli/dist/cli.js /tmp/tutorial data/transcript.json
node measure_height.mjs ../../../packages/tevm-cli/dist/cli.js /tmp/tutorial/sessions/demo.json /tmp/tutorial/height.json
cp /tmp/tutorial/height.json data/height.json
pnpm format
```

Some captions state counts and months directly. `check.py` fails if the registry data no longer matches them.
`data/source.json` holds the code excerpts with their line numbers, and has to be edited by hand.
