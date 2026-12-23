"""Transfer learning in two stages on a MobileNetV3-Large pretrained on ImageNet.

1. head:      only the new last layer learns; the pretrained layers are frozen.
2. fine-tune: every layer learns, with a much smaller learning rate.

The checkpoint with the best validation balanced accuracy is kept. The test
split is never read here.
"""
import argparse
import time
from pathlib import Path

import torch
from torch import nn

from common import (ML_DIR, ManifestDataset, build_model, eval_transform, limit_cpu, pick_device,
                    read_json, save_checkpoint, set_seed, train_transform, write_csv, write_json)


def balanced_accuracy(predictions, labels, num_classes):
    """Mean of the per-class recalls, so big classes do not hide small ones."""
    total = torch.bincount(labels, minlength=num_classes)
    correct = torch.bincount(labels[predictions == labels], minlength=num_classes)
    return (correct[total > 0] / total[total > 0]).mean().item()


@torch.no_grad()
def validate(model, loader, device, num_classes):
    model.eval()
    predictions, labels = [], []
    for images, target in loader:
        predictions.append(model(images.to(device)).argmax(1).cpu())
        labels.append(target)
    predictions, labels = torch.cat(predictions), torch.cat(labels)
    return (predictions == labels).float().mean().item(), balanced_accuracy(predictions, labels, num_classes)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", type=Path, default=ML_DIR / "data" / "prepared")
    parser.add_argument("--out", type=Path, default=ML_DIR / "runs" / "baseline")
    parser.add_argument("--head-epochs", type=int, default=3)
    parser.add_argument("--fine-tune-epochs", type=int, default=12)
    parser.add_argument("--batch", type=int, default=32)
    parser.add_argument("--size", type=int, default=224)
    parser.add_argument("--head-lr", type=float, default=1e-3)
    parser.add_argument("--fine-tune-lr", type=float, default=1e-4)
    parser.add_argument("--workers", type=int, default=0, help="extra loader processes; each needs about 1 GB RAM")
    parser.add_argument("--threads", type=int, default=4, help="CPU threads to use")
    parser.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu"])
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    set_seed(args.seed)
    limit_cpu(args.threads)
    device = pick_device(args.device)
    classes = read_json(args.data / "classes.json")
    summary = read_json(args.data / "summary.json")
    args.out.mkdir(parents=True, exist_ok=True)

    train_set = ManifestDataset(args.data, "train", classes, train_transform(args.size))
    val_set = ManifestDataset(args.data, "val", classes, eval_transform(args.size))
    options = {"batch_size": args.batch, "num_workers": args.workers, "pin_memory": device.type == "cuda"}
    # BatchNorm cannot train on a leftover batch of one image.
    train_loader = torch.utils.data.DataLoader(
        train_set, shuffle=True, drop_last=len(train_set) % args.batch == 1,
        generator=torch.Generator().manual_seed(args.seed), **options)
    val_loader = torch.utils.data.DataLoader(val_set, **options)

    model = build_model(len(classes), pretrained=True).to(device)
    # Rare classes weigh more; the square root keeps the smallest from dominating.
    counts = torch.bincount(torch.tensor([label for _, label in train_set.rows]), minlength=len(classes)).float()
    loss_fn = nn.CrossEntropyLoss(weight=(counts.mean() / counts).sqrt().to(device), label_smoothing=0.1)
    scaler = torch.amp.GradScaler(enabled=device.type == "cuda")
    print(f"{device} | {len(train_set)} train, {len(val_set)} val, {len(classes)} classes"
          + (" | GENERATED DATA: scores mean nothing for real food" if summary["synthetic"] else ""))

    history, best, epoch, started = [], -1.0, 0, time.time()
    for stage, epochs, lr in (("head", args.head_epochs, args.head_lr),
                              ("fine-tune", args.fine_tune_epochs, args.fine_tune_lr)):
        if not epochs:
            continue
        frozen = stage == "head"
        for p in model.features.parameters():
            p.requires_grad = not frozen
        optimizer = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=lr, weight_decay=0.01)
        scheduler = torch.optim.lr_scheduler.OneCycleLR(optimizer, max_lr=lr, total_steps=epochs * len(train_loader))
        for _ in range(epochs):
            epoch += 1
            tick, loss_sum, seen = time.time(), 0.0, 0
            model.train()
            if frozen:
                model.features.eval()  # keep the pretrained BatchNorm statistics
            for images, labels in train_loader:
                images, labels = images.to(device, non_blocking=True), labels.to(device, non_blocking=True)
                optimizer.zero_grad(set_to_none=True)
                with torch.autocast(device.type, enabled=device.type == "cuda"):
                    loss = loss_fn(model(images), labels)
                scaler.scale(loss).backward()
                scaler.step(optimizer)
                scaler.update()
                scheduler.step()
                loss_sum += loss.item() * len(labels)
                seen += len(labels)
            top1, balanced = validate(model, val_loader, device, len(classes))
            history.append([epoch, stage, round(loss_sum / seen, 4), round(top1, 4), round(balanced, 4),
                            round(time.time() - tick, 1)])
            print("epoch {} {} loss {} val_top1 {} val_balanced {} ({} s)".format(*history[-1]))
            write_csv(args.out / "history.csv",
                      ["epoch", "stage", "train_loss", "val_top1", "val_balanced_accuracy", "seconds"], history)
            if balanced > best:
                best = balanced
                save_checkpoint(args.out / "best.pt", model, {
                    "classes": classes, "size": args.size, "epoch": epoch, "val_balanced_accuracy": balanced,
                    "synthetic": summary["synthetic"], "backbone": "mobilenet_v3_large IMAGENET1K_V2"})

    write_json(args.out / "train.json", {
        "args": {k: str(v) if isinstance(v, Path) else v for k, v in vars(args).items()},
        "data": summary, "device": torch.cuda.get_device_name() if device.type == "cuda" else "cpu",
        "torch": torch.__version__, "best_val_balanced_accuracy": best, "seconds": round(time.time() - started, 1),
        "peak_gpu_mb": round(torch.cuda.max_memory_reserved() / 2**20) if device.type == "cuda" else None})
    print(f"Best validation balanced accuracy {best:.4f}; saved {args.out / 'best.pt'}")


if __name__ == "__main__":
    main()
