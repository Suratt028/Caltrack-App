"""Draws a tiny fake dataset so the pipeline can be tested without downloading photos.

The pictures are coloured shapes, not food. A score on them says only that the
code runs; it says nothing about recognising real dishes.
"""
import argparse
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

from common import ML_DIR, SYNTHETIC_MARKER

# Real label names, so the label -> foodId step is tested too.
CLASSES = {
    "GaengKeawWan": ((120, 160, 70), "blob"),
    "Joke": ((225, 215, 195), "blob"),
    "KaoManGai": ((235, 220, 170), "slices"),
    "PadThai": ((205, 120, 50), "strands"),
    "Somtam": ((215, 165, 80), "strands"),
    "TomYumGoong": ((200, 80, 40), "blob"),
}


def jitter(rng, color, amount=30):
    return tuple(max(0, min(255, c + rng.randint(-amount, amount))) for c in color)


def draw(rng, color, pattern, size=320):
    image = Image.new("RGB", (size, size), jitter(rng, (130, 110, 95), 60))
    pen = ImageDraw.Draw(image)
    cx, cy, r = (rng.randint(130, 190), rng.randint(130, 190), rng.randint(95, 135))
    pen.ellipse((cx - r, cy - r, cx + r, cy + r), fill=jitter(rng, (235, 235, 235), 15))
    for _ in range(45):
        x, y = cx + rng.randint(-r, r) * 0.6, cy + rng.randint(-r, r) * 0.6
        fill = jitter(rng, color)
        if pattern == "blob":
            s = rng.randint(8, 24)
            pen.ellipse((x - s, y - s, x + s, y + s), fill=fill)
        elif pattern == "strands":
            pen.line((x, y, x + rng.randint(-50, 50), y + rng.randint(-50, 50)), fill=fill, width=4)
        else:
            pen.rectangle((x, y, x + rng.randint(20, 45), y + 9), fill=fill)
    return image.filter(ImageFilter.GaussianBlur(rng.uniform(0, 1.5)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ML_DIR / "data" / "synthetic-raw")
    parser.add_argument("--per-class", type=int, default=40)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    rng = random.Random(args.seed)
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / SYNTHETIC_MARKER).write_text("Generated shapes, not food photos.\n", encoding="utf-8")
    for name, (color, pattern) in CLASSES.items():
        folder = args.out / name
        folder.mkdir(exist_ok=True)
        for i in range(args.per_class):
            draw(rng, color, pattern).save(folder / f"{i:03d}.jpg", quality=88)
    print(f"Wrote {len(CLASSES) * args.per_class} generated images to {args.out}")


if __name__ == "__main__":
    main()
