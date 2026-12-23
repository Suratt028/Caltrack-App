"""Shared helpers for the CalTrack food classifier (see ml/README.md)."""
import csv
import json
import os
import random
import sys
from pathlib import Path

ML_DIR = Path(__file__).resolve().parent
# Keep the pretrained weights inside ml/ (git-ignored) instead of the user profile.
os.environ.setdefault("TORCH_HOME", str(ML_DIR / ".cache"))
# Needed by torch.use_deterministic_algorithms on CUDA; must be set before CUDA starts.
os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")

import numpy as np  # noqa: E402
import torch  # noqa: E402
from PIL import Image  # noqa: E402
from torch import nn  # noqa: E402
from torchvision import models, transforms  # noqa: E402

for stream in (sys.stdout, sys.stderr):
    stream.reconfigure(encoding="utf-8")

IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
SPLITS = ("train", "val", "test")
SYNTHETIC_MARKER = "SYNTHETIC.txt"
MEAN, STD = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


def write_json(path, value):
    Path(path).write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def write_csv(path, header, rows):
    # The BOM makes Excel show Thai correctly.
    with open(path, "w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        writer.writerows(rows)


def set_seed(seed):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    torch.backends.cudnn.benchmark = False
    torch.use_deterministic_algorithms(True, warn_only=True)


def limit_cpu(threads):
    torch.set_num_threads(max(1, threads))


def pick_device(name):
    if name == "auto":
        name = "cuda" if torch.cuda.is_available() else "cpu"
    return torch.device(name)


def build_model(num_classes, pretrained):
    """MobileNetV3-Large with its 1000-class ImageNet layer replaced by ours."""
    weights = models.MobileNet_V3_Large_Weights.IMAGENET1K_V2 if pretrained else None
    model = models.mobilenet_v3_large(weights=weights)
    model.classifier[3] = nn.Linear(model.classifier[3].in_features, num_classes)
    return model


def eval_transform(size):
    return transforms.Compose([
        transforms.Resize(round(size * 256 / 224)),
        transforms.CenterCrop(size),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])


def train_transform(size):
    # No hue changes: colour separates dishes such as green curry and massaman.
    return transforms.Compose([
        transforms.RandomResizedCrop(size, scale=(0.5, 1.0)),
        transforms.RandomHorizontalFlip(),
        transforms.RandomRotation(15),
        transforms.ColorJitter(brightness=0.25, contrast=0.2, saturation=0.15),
        transforms.ToTensor(),
        transforms.Normalize(MEAN, STD),
    ])


class ManifestDataset(torch.utils.data.Dataset):
    """Images of one split, as listed in manifest.csv by prepare.py."""

    def __init__(self, prepared_dir, split, classes, transform):
        self.root = Path(prepared_dir)
        self.transform = transform
        index = {name: i for i, name in enumerate(classes)}
        with open(self.root / "manifest.csv", encoding="utf-8-sig", newline="") as f:
            self.rows = [(r["file"], index[r["label"]]) for r in csv.DictReader(f) if r["split"] == split]
        if not self.rows:
            raise SystemExit(f"No images in split '{split}' of {self.root}")

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, i):
        file, label = self.rows[i]
        with Image.open(self.root / file) as image:
            return self.transform(image.convert("RGB")), label


def save_checkpoint(path, model, meta):
    torch.save({"state": model.state_dict(), "meta": meta}, path)


def load_checkpoint(path, device):
    # weights_only=True refuses pickled code, so a checkpoint cannot run anything.
    checkpoint = torch.load(path, map_location="cpu", weights_only=True)
    model = build_model(len(checkpoint["meta"]["classes"]), pretrained=False)
    model.load_state_dict(checkpoint["state"])
    return model.to(device).eval(), checkpoint["meta"]

