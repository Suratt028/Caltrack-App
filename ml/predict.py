"""Names the dish in one photo and links it to the food database. Prints JSON.

It gives no weight or calories: a classifier only answers "which dish".
"""
import argparse
import json
from pathlib import Path

import torch
from PIL import Image, ImageOps

from common import ML_DIR, eval_transform, limit_cpu, load_checkpoint, pick_device, read_json
from labels import load_foods, resolve


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", type=Path)
    parser.add_argument("--model", type=Path, default=ML_DIR / "runs" / "baseline" / "best.pt")
    parser.add_argument("--top", type=int, default=5)
    parser.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu"])
    args = parser.parse_args()

    limit_cpu(4)
    device = pick_device(args.device)
    model, meta = load_checkpoint(args.model, device)
    with Image.open(args.image) as image:
        tensor = eval_transform(meta["size"])(ImageOps.exif_transpose(image).convert("RGB"))
    with torch.no_grad():
        scores, order = model(tensor[None].to(device)).softmax(1)[0].cpu().topk(min(args.top, len(meta["classes"])))

    metrics_file = args.model.parent / "metrics.json"
    threshold = read_json(metrics_file)["fallback"]["threshold_from_val"] if metrics_file.exists() else None
    foods = load_foods()
    print(json.dumps({
        "source": "caltrack_classifier",
        "synthetic_model": meta["synthetic"],
        "threshold": threshold,
        # False (or no measured threshold) means: ask Gemini instead.
        "trusted": threshold is not None and scores[0].item() >= threshold,
        "predictions": [{"label": meta["classes"][i], "confidence": round(s, 4), **resolve(meta["classes"][i], foods)}
                        for s, i in zip(scores.tolist(), order.tolist())],
    }, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
