"""Unpacks a Hugging Face image dataset (Parquet files) into folders for prepare.py.

<parquet>/train-00000-of-*.parquet -> <out>/train/<ClassName>/<number>.jpg
Class names come from the Hugging Face metadata stored in the Parquet file.
"""
import argparse
import json
from collections import Counter
from pathlib import Path

import pyarrow.parquet as pq

from labels import ML_DIR

SUFFIX = {b"\xff\xd8": ".jpg", b"\x89P": ".png", b"RI": ".webp", b"BM": ".bmp"}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("parquet", type=Path)
    parser.add_argument("--out", type=Path, default=ML_DIR / "data" / "raw")
    args = parser.parse_args()

    files = sorted(args.parquet.glob("*.parquet"))
    if not files:
        raise SystemExit(f"No .parquet files in {args.parquet}")
    if args.out.exists() and any(args.out.iterdir()):
        raise SystemExit(f"{args.out} is not empty; choose another --out")

    counts, unknown = Counter(), 0
    for file in files:
        split = file.name.split("-")[0]
        table = pq.ParquetFile(file)
        features = json.loads(table.schema_arrow.metadata[b"huggingface"])["info"]["features"]
        label = features["label"]
        names = label.get("names") or label["class_label"]["names"]
        # Small batches: the photos of a whole file do not fit in this computer's memory.
        for batch in table.iter_batches(batch_size=32, columns=["image", "label"]):
            for row in batch.to_pylist():
                data = row["image"]["bytes"]
                suffix = SUFFIX.get(data[:2])
                if not suffix:
                    unknown += 1
                    continue
                folder = args.out / split / names[row["label"]]
                folder.mkdir(parents=True, exist_ok=True)
                (folder / f"{counts[split]:05d}{suffix}").write_bytes(data)
                counts[split] += 1
    print(dict(counts), f"skipped, unknown format: {unknown}")


if __name__ == "__main__":
    main()
