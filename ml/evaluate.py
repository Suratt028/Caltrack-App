"""Measures a trained model on the test split.

Writes metrics.json, per-class.csv, confusion-matrix.csv/.png and
confused-pairs.csv next to the checkpoint.

It also picks the confidence threshold for "trust our model, else ask Gemini".
The threshold is chosen on validation and only then measured on test; choosing
it on test would make the result look better than it is.
"""
import argparse
import math
import time
from pathlib import Path

import numpy as np
import torch
from PIL import Image

from common import (ML_DIR, ManifestDataset, eval_transform, limit_cpu, load_checkpoint, pick_device,
                    write_csv, write_json)


@torch.no_grad()
def run(model, data, split, meta, device, batch):
    dataset = ManifestDataset(data, split, meta["classes"], eval_transform(meta["size"]))
    probabilities, labels = [], []
    for images, target in torch.utils.data.DataLoader(dataset, batch_size=batch):
        probabilities.append(model(images.to(device)).softmax(1).cpu())
        labels.append(target)
    return torch.cat(probabilities).numpy(), torch.cat(labels).numpy(), [file for file, _ in dataset.rows]


def wilson(correct, total, z=1.96):
    """95% range for a proportion; small test sets give wide ranges."""
    p, d = correct / total, 1 + z * z / total
    middle = (p + z * z / (2 * total)) / d
    half = z * math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / d
    return [round(middle - half, 4), round(middle + half, 4)]


def pick_threshold(probabilities, labels, target):
    """Lowest confidence at which answers above it are right at least `target` of the time."""
    confidence, right = probabilities.max(1), probabilities.argmax(1) == labels
    order = np.argsort(-confidence)
    precision = np.cumsum(right[order]) / np.arange(1, len(order) + 1)
    # Equal confidences stand or fall together, so only cut where the value changes.
    ends = np.append(np.diff(confidence[order]) != 0, True)
    ok = np.flatnonzero((precision >= target) & ends)
    return float(confidence[order][ok[-1]]) if len(ok) else None


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", type=Path, default=ML_DIR / "data" / "prepared")
    parser.add_argument("--model", type=Path, default=ML_DIR / "runs" / "baseline" / "best.pt")
    parser.add_argument("--target-precision", type=float, default=0.95)
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu"])
    args = parser.parse_args()

    limit_cpu(args.threads)
    device = pick_device(args.device)
    model, meta = load_checkpoint(args.model, device)
    classes, out = meta["classes"], args.model.parent
    n = len(classes)

    val_p, val_y, _ = run(model, args.data, "val", meta, device, args.batch)
    started = time.time()
    p, y, files = run(model, args.data, "test", meta, device, args.batch)
    seconds = time.time() - started

    guess = p.argmax(1)
    k = min(5, n)
    top5 = (np.argsort(-p, axis=1)[:, :k] == y[:, None]).any(1)
    matrix = np.zeros((n, n), dtype=int)  # rows: true class, columns: predicted class
    np.add.at(matrix, (y, guess), 1)
    hits, support, predicted = matrix.diagonal(), matrix.sum(1), matrix.sum(0)
    recall = hits / np.maximum(support, 1)
    precision = hits / np.maximum(predicted, 1)
    f1 = 2 * precision * recall / np.maximum(precision + recall, 1e-12)

    threshold = pick_threshold(val_p, val_y, args.target_precision)
    fallback = {"target_precision": args.target_precision, "threshold_from_val": threshold}
    if threshold is not None:
        trusted = p.max(1) >= threshold
        fallback["test_share_answered_by_our_model"] = round(float(trusted.mean()), 4)
        fallback["test_precision_when_answered"] = (
            round(float((guess == y)[trusted].mean()), 4) if trusted.any() else None)

    metrics = {
        "synthetic": meta["synthetic"],
        "note": "Generated shapes, NOT food: shows that the code runs, not how accurate it is."
                if meta["synthetic"] else "Measured on the held-out test split of the training dataset.",
        "test_images": len(y), "classes": n,
        "top1": round(float((guess == y).mean()), 4), "top1_95ci": wilson(int((guess == y).sum()), len(y)),
        "top5": round(float(top5.mean()), 4), "top5_95ci": wilson(int(top5.sum()), len(y)),
        "balanced_accuracy": round(float(recall.mean()), 4), "macro_f1": round(float(f1.mean()), 4),
        "random_guess_top1": round(1 / n, 4),
        "fallback": fallback,
        "device": str(device), "ms_per_image_including_loading": round(seconds / len(y) * 1000, 1),
    }
    write_json(out / "metrics.json", metrics)
    write_csv(out / "per-class.csv", ["class", "test_images", "precision", "recall", "f1"],
              [[c, support[i], round(precision[i], 4), round(recall[i], 4), round(f1[i], 4)]
               for i, c in enumerate(classes)])
    write_csv(out / "confusion-matrix.csv", ["true \\ predicted", *classes],
              [[c, *matrix[i]] for i, c in enumerate(classes)])
    pairs = [(classes[i], classes[j], matrix[i, j]) for i in range(n) for j in range(n) if i != j and matrix[i, j]]
    write_csv(out / "confused-pairs.csv", ["true", "predicted", "count"], sorted(pairs, key=lambda t: -t[2]))
    write_csv(out / "test-predictions.csv", ["file", "true", "predicted", "confidence"],
              [[f, classes[t], classes[g], round(float(c), 4)] for f, t, g, c in zip(files, y, guess, p.max(1))])
    # Row-normalised picture: a bright diagonal is good. Rows are true classes, in classes order.
    shade = 255 - np.round(matrix / np.maximum(support, 1)[:, None] * 255).astype(np.uint8)
    cell = max(8, 800 // n)
    Image.fromarray(shade).resize((n * cell, n * cell), Image.Resampling.NEAREST).save(out / "confusion-matrix.png")

    for key, value in metrics.items():
        print(f"{key}: {value}")


if __name__ == "__main__":
    main()
