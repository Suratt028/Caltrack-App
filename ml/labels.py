"""Maps class labels to foodId, and checks label-map.json against the food file.

Needs only plain Python. Run it again whenever the food file changes:
    python labels.py [--foods path/to/foods.json]
Exits 1 if a label with mapped foods finds none of them in data/foods.json.
"""
import argparse
import json
import sys
from collections import Counter
from pathlib import Path

ML_DIR = Path(__file__).resolve().parent
FINAL_FOODS = ML_DIR.parent / "data" / "foods.json"
OLD_FOODS = ML_DIR.parent / "thaiFoods_final.json"  # smaller; used until FINAL_FOODS is merged


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8-sig"))


LABEL_MAP = read_json(ML_DIR / "label-map.json")["labels"]


def default_foods_file():
    return FINAL_FOODS if FINAL_FOODS.exists() else OLD_FOODS


def load_foods(path=None):
    """Foods by id, without the rows docs/food-data.md says not to use as a match."""
    return {str(f["foodId"]): f for f in read_json(path or default_foods_file())
            if not f.get("duplicateOf") and "incomplete" not in (f.get("flags") or [])}


def find_food(choice, foods):
    """The mapped row, only while its name is still the one the mapping was made for."""
    food = foods.get(choice["foodId"])
    if food and str(food.get("nameTh", "")).strip() == choice["nameTh"]:
        return food
    same_name = [f for f in foods.values() if str(f.get("nameTh", "")).strip() == choice["nameTh"]]
    return same_name[0] if len(same_name) == 1 else None


def resolve(label, foods):
    """The label's best food that is in the food file; its choices are listed best first."""
    entry = LABEL_MAP.get(label, {"nameTh": None, "foods": []})
    for choice in entry["foods"]:
        food = find_food(choice, foods)
        if food:
            return {"nameTh": entry["nameTh"], "foodId": str(food["foodId"]),
                    "dbNameTh": food["nameTh"], "match": choice["match"]}
    return {"nameTh": entry["nameTh"], "foodId": None, "dbNameTh": None, "match": "none"}


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--foods", type=Path, default=default_foods_file())
    args = parser.parse_args()

    foods = load_foods(args.foods)
    print(f"Food file: {args.foods.name} ({len(foods)} usable foods)")
    results = {label: resolve(label, foods) for label in LABEL_MAP}
    for label, r in results.items():
        print(f"{r['match']:6} {label}: {r['foodId'] or '-'} {r['dbNameTh'] or ''}")
    print(f"{len(results)} labels:", dict(Counter(r["match"] for r in results.values())))
    lost = [label for label, r in results.items() if LABEL_MAP[label]["foods"] and not r["foodId"]]
    if lost:
        print("Mapped, but not in this food file:", ", ".join(lost))
    # The old file never had the INMU rows, so losses there are expected.
    sys.exit(1 if lost and args.foods.name != OLD_FOODS.name else 0)


if __name__ == "__main__":
    main()
