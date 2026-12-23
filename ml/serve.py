"""Answers "which dish is this?" over HTTP for the backend's shadow test.

    python serve.py [--port 8500] [--model runs/baseline/best.pt]

POST /classify  body: the JPEG, PNG or WebP file itself -> the same JSON as predict.py
GET  /health    -> {"ok": true, "model": ...}

It listens on this computer only and keeps no photos. The backend compares the
answer with Gemini's; users never see it (docs/shadow-scan.md).
"""
import argparse
import hashlib
import io
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
from PIL import Image, ImageOps

from common import ML_DIR, eval_transform, limit_cpu, load_checkpoint, pick_device, read_json
from labels import load_foods, resolve

MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 40_000_000
TOP = 5


class Classifier:
    def __init__(self, path, device):
        self.device = pick_device(device)
        self.model, self.meta = load_checkpoint(path, self.device)
        self.transform = eval_transform(self.meta["size"])
        self.foods = load_foods()
        metrics = path.parent / "metrics.json"
        self.threshold = read_json(metrics)["fallback"]["threshold_from_val"] if metrics.exists() else None
        # Tells results of different trainings apart in the scan logs.
        self.version = f"{path.parent.name}-{hashlib.sha256(path.read_bytes()).hexdigest()[:8]}"
        self.lock = threading.Lock()

    def classify(self, data):
        with Image.open(io.BytesIO(data), formats=("JPEG", "PNG", "WEBP")) as image:
            if image.width * image.height > MAX_PIXELS:
                raise ValueError("image is too large")
            tensor = self.transform(ImageOps.exif_transpose(image).convert("RGB"))
        with self.lock, torch.no_grad():
            scores, order = self.model(tensor[None].to(self.device)).softmax(1)[0].cpu().topk(
                min(TOP, len(self.meta["classes"])))
        labels = [self.meta["classes"][i] for i in order.tolist()]
        return {
            "source": "caltrack_classifier",
            "model": self.version,
            "threshold": self.threshold,
            # False (or no measured threshold) means: ask Gemini instead.
            "trusted": self.threshold is not None and scores[0].item() >= self.threshold,
            "predictions": [{"label": label, "confidence": round(score, 4), **resolve(label, self.foods)}
                            for label, score in zip(labels, scores.tolist())],
        }


def make_handler(classifier):
    class Handler(BaseHTTPRequestHandler):
        timeout = 15  # a client that stops sending must not hold a thread

        def reply(self, status, value):
            body = json.dumps(value, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            if self.path == "/health":
                return self.reply(200, {"ok": True, "model": classifier.version})
            return self.reply(404, {"error": "not found"})

        def do_POST(self):
            if self.path != "/classify":
                return self.reply(404, {"error": "not found"})
            # An image type can't be sent by another website without a CORS check, which we never pass.
            if not self.headers.get("Content-Type", "").startswith("image/"):
                return self.reply(415, {"error": "send the image itself with an image/* content type"})
            length = self.headers.get("Content-Length", "")
            if not length.isdigit() or not 0 < int(length) <= MAX_BYTES:
                return self.reply(413, {"error": "the image must be 1 byte to 10 MB"})
            started = time.perf_counter()
            try:
                result = classifier.classify(self.rfile.read(int(length)))
            except Exception as error:  # broken or unsupported file
                return self.reply(422, {"error": f"could not read the image: {type(error).__name__}"})
            result["ms"] = round((time.perf_counter() - started) * 1000)
            return self.reply(200, result)

        def log_message(self, *args):
            pass

    return Handler


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", type=Path, default=ML_DIR / "runs" / "baseline" / "best.pt")
    parser.add_argument("--port", type=int, default=8500)
    parser.add_argument("--device", default="cpu", choices=["auto", "cuda", "cpu"])
    args = parser.parse_args()

    limit_cpu(2)
    classifier = Classifier(args.model.resolve(), args.device)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(classifier))
    print(f"Food classifier {classifier.version} on http://127.0.0.1:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
