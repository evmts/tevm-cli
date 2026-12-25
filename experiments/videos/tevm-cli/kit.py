"""Small drawing and timing kit for the tevm-cli videos (Pillow only)."""

import contextlib
import re

from PIL import Image, ImageDraw, ImageFont

W, H, FPS = 1280, 720, 24
BAND = 612  # top of the caption band; scene content must stay above it
SAFE = (40, 20, W - 40, BAND - 8)

BG, INK, MUTED, LINE = "#EDF1F4", "#16213A", "#55627A", "#C5CED9"
WHITE, BLUE, RED, GREEN = "#FFFFFF", "#2456C7", "#C0402A", "#1C7C54"
PALE_BLUE, PALE_RED, PALE_GREEN = "#DCE6FA", "#F8E1DB", "#DAEEE4"
C_TEXT, C_DIM, C_KEY, C_STR, C_NUM = "#E6ECF7", "#8595B4", "#8FB8FF", "#9ADBB4", "#F5C77E"

FONT_DIRS = "/usr/share/fonts/truetype"
FACES = {
    "sans": f"{FONT_DIRS}/liberation/LiberationSans-Regular.ttf",
    "bold": f"{FONT_DIRS}/liberation/LiberationSans-Bold.ttf",
    "mono": f"{FONT_DIRS}/jetbrains-mono/JetBrainsMono-Regular.ttf",
    "monob": f"{FONT_DIRS}/jetbrains-mono/JetBrainsMono-Bold.ttf",
}
_fonts = {}


def font(face, size):
    # BASIC layout keeps code ligatures off, so === and => show as typed.
    if (face, size) not in _fonts:
        _fonts[face, size] = ImageFont.truetype(FACES[face], size, layout_engine=ImageFont.Layout.BASIC)
    return _fonts[face, size]


def ease(x):
    x = min(1.0, max(0.0, x))
    return 1 - (1 - x) ** 3


def wrap(text, fnt, width):
    lines, cur = [], ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if fnt.getlength(trial) > width and cur:
            lines.append(cur)
            cur = word
        else:
            cur = trial
    return lines + [cur]


def balance(text, fnt, width):
    """Wrap to the fewest lines, then narrow the box so the lines are of similar length."""
    lines = wrap(text, fnt, width)
    while len(lines) > 1 and len(tighter := wrap(text, fnt, width - 20)) == len(lines):
        width, lines = width - 20, tighter
    return lines


class LayoutError(Exception):
    pass


class Scene:
    """`captions` drive timing: scene length is the sum of caption lengths."""

    def __init__(self, name, captions, draw):
        self.name, self.captions, self.draw = name, captions, draw
        self.lengths = [round(max(3.0, len(c) / 16 + 0.6) * FPS) / FPS for c in captions]
        self.duration = sum(self.lengths)

    def cue(self, i):
        return sum(self.lengths[:i])


class Canvas:
    def __init__(self, scene, t):
        self.scene, self.t = scene, t
        self.img = Image.new("RGB", (W, H), BG)
        self.d = ImageDraw.Draw(self.img)
        self.dy = 0
        self.boxes = []  # visible text boxes, used by check.py for overlap tests

    def p(self, cue, delay=0.0, dur=0.6):
        """Eased progress since caption `cue` started, plus a delay in seconds."""
        return ease((self.t - self.scene.cue(cue) - delay) / dur)

    @contextlib.contextmanager
    def show(self, cue, delay=0.0, rise=10):
        """Fade and lift everything drawn inside the block. Yields False before it starts."""
        p = self.p(cue, delay)
        if p <= 0:
            keep, boxes = (self.img, self.d), list(self.boxes)
            self.img = self.img.copy()
            self.d = ImageDraw.Draw(self.img)
            yield False
            (self.img, self.d), self.boxes = keep, boxes
            return
        if p >= 1:
            yield True
            return
        base = self.img
        self.img = base.copy()
        self.d = ImageDraw.Draw(self.img)
        self.dy = round((1 - p) * rise)
        yield True
        self.dy = 0
        self.img = Image.blend(base, self.img, p)
        self.d = ImageDraw.Draw(self.img)

    def text(self, x, y, s, size=24, face="sans", fill=INK, anchor="ls", right=None):
        """Draw one line. `right` is the x the text may not cross."""
        f = font(face, size)
        box = self.d.textbbox((x, y), s, font=f, anchor=anchor)
        limit = SAFE[2] if right is None else right
        if box[0] < SAFE[0] or box[2] > limit or box[1] < SAFE[1] or box[3] > SAFE[3]:
            raise LayoutError(f"{self.scene.name}: {s!r} at {box} leaves its area (right limit {limit})")
        self.boxes.append((box, s))
        self.d.text((x, y + self.dy), s, font=f, fill=fill, anchor=anchor)
        return box[2]

    def para(self, x, y, s, width, size=24, face="sans", fill=INK, lead=1.35):
        for line in wrap(s, font(face, size), width):
            self.text(x, y, line, size, face, fill, right=x + width + 1)
            y += round(size * lead)
        return y

    def rect(self, x0, y0, x1, y1, fill=WHITE, outline=None, r=8, width=2):
        self.d.rounded_rectangle((x0, y0 + self.dy, x1, y1 + self.dy), r, fill=fill, outline=outline, width=width)

    def line(self, pts, fill=LINE, width=2):
        self.d.line([(x, y + self.dy) for x, y in pts], fill=fill, width=width, joint="curve")

    def dot(self, x, y, r, fill):
        self.d.ellipse((x - r, y - r + self.dy, x + r, y + r + self.dy), fill=fill)

    def arrow(self, x0, y0, x1, y1, fill=MUTED, width=3, grow=1.0):
        """Horizontal or vertical arrow, drawn up to `grow` of its length."""
        if grow <= 0:
            return
        x1, y1 = x0 + (x1 - x0) * grow, y0 + (y1 - y0) * grow
        self.line([(x0, y0), (x1, y1)], fill, width)
        sx, sy = (x1 > x0) - (x1 < x0), (y1 > y0) - (y1 < y0)
        y1 += self.dy
        head = [(x1 + 4 * sx, y1 + 4 * sy), (x1 - 9 * sx - 7 * sy, y1 - 9 * sy - 7 * sx),
                (x1 - 9 * sx + 7 * sy, y1 - 9 * sy + 7 * sx)]
        self.d.polygon(head, fill=fill)

    def heading(self, s, sub=None):
        self.text(56, 84, s, 36, "bold")
        if sub:
            self.text(56, 118, sub, 20, fill=MUTED)

    TOKEN = re.compile(r"(//.*$|#.*$)|('[^']*'|`[^`]*`|\"[^\"]*\")|\b(const|let|if|for|of|await|async|return|new|true|false"
                       r"|function|contract|public|pragma|uint256|undefined|typeof|as|throw)\b|\b(0x[0-9a-fA-F]+|\d+n?)\b")

    def code(self, x, y, lines, x1, size=19, first=None, lead=1.5, title=None, hot=()):
        """Dark code panel. `first` numbers lines from that source line; `hot` marks line indexes."""
        step = round(size * lead)
        top = y + (34 if title else 0)
        self.rect(x, y, x1, top + step * len(lines) + 22, INK)
        if title:
            self.text(x + 18, y + 27, title, 16, "mono", C_DIM, right=x1 - 12)
        f = font("mono", size)
        gutter = f.getlength("0000 ") if first else 0
        for i, raw in enumerate(lines):
            base = top + 10 + step * i + round(size * 1.05)
            if i in hot:
                self.d.rectangle((x + 4, base - size - 4 + self.dy, x1 - 4, base + 8 + self.dy), fill="#2A3A61")
            s = raw.replace("\t", "  ")
            if first:
                self.text(x + 18, base, f"{first + i:>3}", size, "mono", C_DIM)
            cx, pos = x + 18 + gutter, 0
            end = cx + f.getlength(s)
            if end > x1 - 12:
                raise LayoutError(f"{self.scene.name}: code line too wide by {end - x1 + 12:.0f}px: {s!r}")
            if s.strip():
                self.boxes.append(((cx, base - size, end, base + 5), s))
            for m in self.TOKEN.finditer(s):
                self.d.text((cx + f.getlength(s[:pos]), base + self.dy), s[pos:m.start()], font=f, fill=C_TEXT, anchor="ls")
                color = (C_DIM, C_STR, C_KEY, C_NUM)[m.lastindex - 1]
                self.d.text((cx + f.getlength(s[:m.start()]), base + self.dy), m.group(), font=f, fill=color, anchor="ls")
                pos = m.end()
            self.d.text((cx + f.getlength(s[:pos]), base + self.dy), s[pos:], font=f, fill=C_TEXT, anchor="ls")
        return top + step * len(lines) + 22

    def term(self, x, y, rows, x1, size=19, lead=1.5):
        """Terminal panel. rows: (kind, text, cue, delay); kind is cmd, more, out, good, bad or note."""
        step = round(size * lead)
        bottom = y + step * len(rows) + 26
        self.rect(x, y, x1, bottom, INK)
        colors = {"cmd": C_TEXT, "more": C_TEXT, "out": C_DIM, "good": C_STR, "bad": "#FF9C87", "note": C_NUM}
        for i, (kind, s, cue, delay) in enumerate(rows):
            if self.p(cue, delay) <= 0:
                continue
            base = y + 12 + step * i + round(size * 1.05)
            tx = x + 18
            if kind == "cmd":
                self.text(tx, base, "$", size, "monob", C_KEY)
                tx += font("mono", size).getlength("$ ")
                shown = s[: int(len(s) * min(1, (self.t - self.scene.cue(cue) - delay) / 0.7))]
                s = shown
            if s:
                self.text(tx, base, s, size, "mono", colors[kind], right=x1 - 12)
        return bottom


def render_frame(scene, t, label, progress, caption):
    c = Canvas(scene, t)
    scene.draw(c)
    c.text(56, 40, "tevm-cli", 17, "monob", BLUE)
    c.text(148, 40, label, 17, "mono", MUTED)
    d = ImageDraw.Draw(c.img)
    d.rectangle((0, BAND, W, H), fill=INK)
    d.rectangle((0, BAND, round(W * progress), BAND + 4), fill=BLUE)
    f = font("sans", 29)
    lines = balance(caption, f, W - 160)
    if len(lines) > 2:
        raise LayoutError(f"caption needs {len(lines)} lines: {caption!r}")
    y = BAND + 58 - 19 * (len(lines) - 1)
    for line in lines:
        d.text((W // 2, y), line, font=f, fill=WHITE, anchor="mm")
        y += 38
    return c
