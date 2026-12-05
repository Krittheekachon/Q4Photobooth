"""Generate the small set of PWA / notification icons.

Run: python tools/make_icons.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)

CREAM = "#FBF6F1"
INK = "#2A211E"
GOLD = "#C09A57"
ROSE = "#A65F68"


def scaled(size: int, scale: int = 4) -> tuple[Image.Image, ImageDraw.ImageDraw, int]:
    canvas = Image.new("RGBA", (size * scale, size * scale), CREAM)
    draw = ImageDraw.Draw(canvas)
    return canvas, draw, scale


def save(canvas: Image.Image, size: int, name: str, mode: str = "RGBA") -> None:
    canvas = canvas.resize((size, size), Image.Resampling.LANCZOS)
    if mode == "RGB":
        canvas = canvas.convert("RGB")
    canvas.save(OUT / name, quality=95)


def draw_mark(size: int, maskable: bool = False) -> Image.Image:
    scale = 4
    canvas = Image.new("RGBA", (size * scale, size * scale), CREAM)
    draw = ImageDraw.Draw(canvas)
    s = scale
    inset = int(size * (0.10 if maskable else 0.045)) * s
    draw.rounded_rectangle(
        (inset, inset, (size * s) - inset, (size * s) - inset),
        radius=int(size * (0.20 if maskable else 0.23)) * s,
        outline=GOLD,
        width=max(2, int(size * 0.008)) * s,
    )

    # Camera body
    body = (
        int(size * 0.20) * s,
        int(size * 0.31) * s,
        int(size * 0.80) * s,
        int(size * 0.73) * s,
    )
    draw.rounded_rectangle(body, radius=int(size * 0.055) * s, outline=INK, width=int(size * 0.028) * s)

    # Viewfinder hump
    hump = (
        int(size * 0.29) * s,
        int(size * 0.24) * s,
        int(size * 0.45) * s,
        int(size * 0.33) * s,
    )
    draw.rounded_rectangle(hump, radius=int(size * 0.02) * s, outline=INK, width=int(size * 0.026) * s)

    # Lens
    lens = (
        int(size * 0.39) * s,
        int(size * 0.39) * s,
        int(size * 0.61) * s,
        int(size * 0.61) * s,
    )
    draw.ellipse(lens, outline=INK, width=int(size * 0.028) * s)
    draw.ellipse(
        (
            int(size * 0.455) * s,
            int(size * 0.455) * s,
            int(size * 0.545) * s,
            int(size * 0.545) * s,
        ),
        fill=ROSE,
    )

    # Sparkle
    cx, cy = int(size * 0.77) * s, int(size * 0.20) * s
    arm = int(size * 0.055) * s
    draw.line((cx - arm, cy, cx + arm, cy), fill=GOLD, width=int(size * 0.018) * s)
    draw.line((cx, cy - arm, cx, cy + arm), fill=GOLD, width=int(size * 0.018) * s)

    # Flash dot
    draw.ellipse(
        (
            int(size * 0.67) * s,
            int(size * 0.36) * s,
            int(size * 0.71) * s,
            int(size * 0.40) * s,
        ),
        fill=GOLD,
    )
    return canvas


def draw_badge(size: int) -> Image.Image:
    scale = 4
    canvas = Image.new("RGBA", (size * scale, size * scale), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    s = scale
    # A simple white camera silhouette for Android's monochrome badge.
    draw.rounded_rectangle(
        (int(size * 0.16) * s, int(size * 0.32) * s, int(size * 0.84) * s, int(size * 0.74) * s),
        radius=int(size * 0.08) * s,
        fill="white",
    )
    draw.rounded_rectangle(
        (int(size * 0.34) * s, int(size * 0.22) * s, int(size * 0.56) * s, int(size * 0.34) * s),
        radius=int(size * 0.03) * s,
        fill="white",
    )
    draw.ellipse(
        (int(size * 0.37) * s, int(size * 0.40) * s, int(size * 0.63) * s, int(size * 0.66) * s),
        outline=(0, 0, 0, 0),
        width=int(size * 0.05) * s,
    )
    # Punch the lens out with transparency.
    draw.ellipse(
        (int(size * 0.40) * s, int(size * 0.43) * s, int(size * 0.60) * s, int(size * 0.63) * s),
        fill=(0, 0, 0, 0),
    )
    return canvas


for dimension, filename in [
    (192, "icon-192.png"),
    (512, "icon-512.png"),
    (180, "icon-180.png"),
]:
    save(draw_mark(dimension), dimension, filename)

save(draw_mark(512, maskable=True), 512, "icon-maskable-512.png")
save(draw_badge(72), 72, "badge-72.png")
print(f"Wrote icons to {OUT}")
