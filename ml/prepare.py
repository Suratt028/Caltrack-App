"""Checks, de-duplicates, shrinks and splits a folder of labelled photos.

Input:  <raw>/<ClassName>/*.jpg, or <raw>/{train,val,test}/<ClassName>/*.jpg
        when the dataset comes with its own split (that split is kept).
Output: <out>/images/..., manifest.csv, classes.json, summary.json

Near-identical photos (same 64-bit difference hash) always share one split.
Otherwise the model could be tested on a photo it has effectively already seen.
"""
import argparse
import hashlib
import random
import shutil
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from common import IMAGE_SUFFIXES, ML_DIR, SPLITS, SYNTHETIC_MARKER, write_csv, write_json

OUTPUT_MARKER = "summary.json"


def difference_hash(image):
    small = np.asarray(image.convert("L").resize((9, 8), Image.Resampling.LANCZOS), dtype=np.int16)
    return np.packbits(small[:, 1:] > small[:, :-1]).tobytes().hex()


def find_images(raw):
    names = {p.name.lower(): p for p in raw.iterdir() if p.is_dir()}
    if "validation" in names:
        names.setdefault("val", names["validation"])
    has_split = "train" in names and "test" in names
    roots = [(s, names[s]) for s in SPLITS if s in names] if has_split else [(None, raw)]
    for split, root in roots:
        for folder in sorted(p for p in root.iterdir() if p.is_dir()):
            for file in sorted(folder.rglob("*")):
                if file.suffix.lower() in IMAGE_SUFFIXES:
                    yield split, folder.name, file


def assign_splits(items, val_share, test_share, seed):
    """Splits each class on its own, moving whole duplicate groups together."""
    rng = random.Random(seed)
    by_class = defaultdict(lambda: defaultdict(list))
    for item in items:
        by_class[item["label"]][item["group"]].append(item)
    for label in sorted(by_class):
        groups = [by_class[label][key] for key in sorted(by_class[label])]
        rng.shuffle(groups)
        total = sum(len(g) for g in groups)
        want = {"test": total * test_share, "val": total * val_share}
        got = Counter()
        for group in groups:
            split = next((s for s in ("test", "val") if got[s] < want[s]), "train")
            got[split] += len(group)
            for item in group:
                item["split"] = split


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("raw", type=Path)
    parser.add_argument("--out", type=Path, default=ML_DIR / "data" / "prepared")
    parser.add_argument("--val", type=float, default=0.15)
    parser.add_argument("--test", type=float, default=0.15)
    parser.add_argument("--edge", type=int, default=256, help="short edge of the saved copies")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    if not args.raw.is_dir():
        raise SystemExit(f"Not a folder: {args.raw}")
    if args.out.exists() and any(args.out.iterdir()):
        # Only ever replace a folder this script made.
        if not (args.out / OUTPUT_MARKER).exists():
            raise SystemExit(f"{args.out} is not empty and was not made by prepare.py; choose another --out")
        shutil.rmtree(args.out)

    items, dropped, seen = [], Counter(), {}
    for split, label, file in find_images(args.raw):
        data = file.read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if digest in seen:
            same = seen[digest]
            dropped["exact_duplicate" if same["label"] == label else "duplicate_with_other_label"] += 1
            # Of two copies, keep the one held out for testing.
            if split and SPLITS.index(split) > SPLITS.index(same["split"]) and same["label"] == label:
                same["split"] = split
            continue
        try:
            with Image.open(file) as image:
                image = ImageOps.exif_transpose(image).convert("RGB")
        except Exception as error:  # damaged files come in many forms
            print(f"skip {file}: {error}")
            dropped["unreadable"] += 1
            continue
        if min(image.size) > args.edge:
            scale = args.edge / min(image.size)
            image = image.resize([round(s * scale) for s in image.size], Image.Resampling.LANCZOS)
        target = args.out / "images" / label / f"{digest[:20]}.jpg"
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target, quality=90)
        item = {"label": label, "split": split, "group": difference_hash(image),
                "file": target.relative_to(args.out).as_posix(), "source": file.relative_to(args.raw).as_posix()}
        seen[digest] = item
        items.append(item)

    if not items:
        raise SystemExit("No readable images found")
    keeps_split = items[0]["split"] is not None
    if not keeps_split:
        assign_splits(items, args.val, args.test, args.seed)
    else:
        if not any(i["split"] == "val" for i in items):
            # Carve validation out of train; the published test set stays as it is.
            train = [i for i in items if i["split"] == "train"]
            assign_splits(train, args.val, 0, args.seed)
        # A near-copy of a held-out photo must not be trained on.
        held_out = {}
        for i in items:
            held_out[i["group"]] = max(held_out.get(i["group"], 0), SPLITS.index(i["split"]))
        kept = [i for i in items if SPLITS.index(i["split"]) == held_out[i["group"]]]
        dropped["near_duplicate_across_splits"] = len(items) - len(kept)
        items = kept

    classes = sorted({i["label"] for i in items})
    counts = {s: Counter(i["label"] for i in items if i["split"] == s) for s in SPLITS}
    missing = [(s, c) for s in SPLITS for c in classes if not counts[s][c]]
    if missing:
        raise SystemExit(f"These classes have no images in a split, add photos or remove the class: {missing}")

    write_csv(args.out / "manifest.csv", ["file", "label", "split", "group", "source"],
              [[i["file"], i["label"], i["split"], i["group"], i["source"]] for i in items])
    write_json(args.out / "classes.json", classes)
    summary = {
        "synthetic": (args.raw / SYNTHETIC_MARKER).exists(),
        "split": "from the dataset" if keeps_split else f"made here, seed {args.seed}",
        "images": {s: sum(counts[s].values()) for s in SPLITS},
        "classes": len(classes),
        "smallest_train_class": min(counts["train"].values()),
        "largest_train_class": max(counts["train"].values()),
        "dropped": dict(dropped),
    }
    write_json(args.out / OUTPUT_MARKER, summary)
    print(summary)


if __name__ == "__main__":
    main()
