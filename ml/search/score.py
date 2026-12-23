"""Scores search results against queries.txt. Needs only plain Python.

    python ml/search/score.py ml/search/results-current.json [more results files]

hit@1 / hit@5: share of queries with a right food first / in the first five.
MRR@10: 1 for a right food in first place, 1/2 for second ... 0 below tenth; averaged.
empty: share of queries that returned nothing.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
GROUPS = ("name", "typo", "alias", "meaning", "english")


def load_foods():
    foods = json.loads((HERE.parents[1] / "data" / "foods.json").read_text(encoding="utf-8"))
    return [f for f in foods if not f.get("duplicateOf")]


def load_queries(foods):
    """[{q, group, half, right}]. Halves alternate: tune on 'dev', report 'test'."""
    queries, seen = [], dict.fromkeys(GROUPS, 0)
    for line in (HERE / "queries.txt").read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        q, group, right, *wrong = [part.strip() for part in line.split(" | ")]
        ids = {str(f["foodId"]) for f in foods if re.search(right, f["nameTh"])
               and not (wrong and re.search(wrong[0], f["nameTh"]))}
        if not ids:
            raise SystemExit(f"No food in data/foods.json answers '{q}'")
        queries.append({"q": q, "group": group, "half": "dev" if seen[group] % 2 == 0 else "test", "right": ids})
        seen[group] += 1
    return queries


def first_right(result, right):
    return next((i + 1 for i, food_id in enumerate(result) if food_id in right), None)


def score(queries, results):
    ranks = [first_right(results[x["q"]], x["right"]) for x in queries]
    n = len(ranks)
    return {
        "n": n,
        "hit@1": sum(r == 1 for r in ranks) / n,
        "hit@5": sum(bool(r) and r <= 5 for r in ranks) / n,
        "MRR@10": sum(1 / r for r in ranks if r and r <= 10) / n,
        "empty": sum(not results[x["q"]] for x in queries) / n,
    }


def report(title, queries, results):
    print(f"\n{title}\n{'':10}{'n':>4}{'hit@1':>8}{'hit@5':>8}{'MRR@10':>8}{'empty':>8}")
    rows = [(g, [x for x in queries if x["group"] == g]) for g in GROUPS]
    rows += [(h, [x for x in queries if x["half"] == h]) for h in ("dev", "test")] + [("all", queries)]
    for name, part in rows:
        s = score(part, results)
        print(f"{name:10}{s['n']:>4}{s['hit@1']:>8.0%}{s['hit@5']:>8.0%}{s['MRR@10']:>8.2f}{s['empty']:>8.0%}")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    queries = load_queries(load_foods())
    for file in sys.argv[1:] or [HERE / "results-current.json"]:
        results = json.loads(Path(file).read_text(encoding="utf-8"))["results"]
        report(Path(file).name, queries, results)
        missed = [x for x in queries if (first_right(results[x["q"]], x["right"]) or 99) > 5]
        print("not in the first five:", ", ".join(x["q"] for x in missed))


if __name__ == "__main__":
    main()
