"""Tries ways to help the current search and scores them on queries.txt.

    fuzzy      letters only: finds names sharing many 2-3 letter pieces with the query
    embedding  multilingual-e5-small: finds names with a close meaning
    current+x  results of the search before fuzzy stay on top, x only fills the places below them

    python run-variants.py                      # fuzzy only, no download
    python run-variants.py --model ..\\.cache\\e5  # also embedding

The fuzzy cut-offs are chosen on the 'dev' half of the queries. Judge by 'test'.
not-food.txt shows what each cut-off costs: a food search should answer those with nothing.
"""
import argparse
import json
import re
import sys
import time
from collections import Counter
from pathlib import Path

import numpy as np

from score import HERE, load_foods, load_queries, report, score

TOP = 20


def normalize(text):
    text = text.lower().replace("\u0e4d\u0e32", "\u0e33")  # two-key sara am -> one letter
    text = re.sub("\u0e33([\u0e48-\u0e4b])", "\\1\u0e33", text)  # tone mark typed after sara am
    return re.sub(r"[\s,()./\-+]+", "", text)


def pieces(text):
    text = f"^{normalize(text)}$"
    return Counter(text[i:i + n] for n in (2, 3) for i in range(len(text) - n + 1))


class Fuzzy:
    def __init__(self, foods):
        self.ids = [str(f["foodId"]) for f in foods]
        # Thai and English names are separate entries of the same food.
        names = [(i, pieces(f[key])) for i, f in enumerate(foods) for key in ("nameTh", "nameEn") if f.get(key)]
        seen = Counter(g for _, grams in names for g in grams)
        self.idf = {g: np.log(len(names) / n) + 1 for g, n in seen.items()}
        self.rare = max(self.idf.values())
        self.names = [(i, grams, self.weight(grams)) for i, grams in names]

    def weight(self, grams):
        return sum(self.idf.get(g, self.rare) * n for g, n in grams.items())

    def search(self, q):
        """[(score 0-1, foodId)], best first. Mostly: how much of the query is in the name."""
        query = pieces(q)
        total = self.weight(query)
        best = np.zeros(len(self.ids))
        for i, grams, size in self.names:
            shared = sum(self.idf[g] * min(n, grams[g]) for g, n in query.items() if g in grams)
            best[i] = max(best[i], 0.7 * shared / total + 0.3 * 2 * shared / (total + size))
        order = np.argsort(-best, kind="stable")[:TOP]
        return [(float(best[i]), self.ids[i]) for i in order]


class Embedding:
    def __init__(self, foods, folder):
        import onnxruntime as ort
        from tokenizers import Padding, Tokenizer, Truncation
        options = ort.SessionOptions()
        options.intra_op_num_threads = 4  # other programs share this computer
        self.session = ort.InferenceSession(str(folder / "model.onnx"), options, providers=["CPUExecutionProvider"])
        self.inputs = {i.name for i in self.session.get_inputs()}
        self.tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json")).compile()
        self.options = {"padding": Padding(pad_id=1, pad_token="<pad>"), "truncation": Truncation(max_length=128)}
        self.ids = [str(f["foodId"]) for f in foods]
        # The model card requires the "passage: " / "query: " prefixes.
        texts = [f"passage: {f['nameTh']} ({f['nameEn']}) {f['foodGroupTh']}" for f in foods]
        self.vectors = np.concatenate([self.encode(texts[i:i + 32]) for i in range(0, len(texts), 32)])

    def encode(self, texts):
        encoded = self.tokenizer.encode_batch(texts, **self.options)
        ids = np.array([e.ids for e in encoded], dtype=np.int64)
        mask = np.array([e.attention_mask for e in encoded], dtype=np.int64)
        feed = {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
        hidden = self.session.run(None, {k: v for k, v in feed.items() if k in self.inputs})[0]
        mean = (hidden * mask[..., None]).sum(1) / mask.sum(1, keepdims=True)
        return mean / np.linalg.norm(mean, axis=1, keepdims=True)

    def search(self, q):
        scores = self.vectors @ self.encode([f"query: {q}"])[0]
        order = np.argsort(-scores, kind="stable")[:TOP]
        return [(float(scores[i]), self.ids[i]) for i in order]


def fill(*lists):
    return list(dict.fromkeys(food_id for part in lists for food_id in part))[:TOP]


def run(engine, queries):
    found, times = {}, []
    for x in queries:
        started = time.perf_counter()
        found[x["q"]] = engine.search(x["q"])
        times.append((time.perf_counter() - started) * 1000)
    return found, round(float(np.median(times)), 1)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--model", type=Path, help="folder with model.onnx and tokenizer.json")
    args = parser.parse_args()

    foods = load_foods()
    queries = load_queries(foods)
    dev = [x for x in queries if x["half"] == "dev"]
    current = json.loads((HERE / "results-current.json").read_text(encoding="utf-8"))["results"]
    variants, info = {"current": current}, {}

    nonsense = [{"q": line.strip()} for line in (HERE / "not-food.txt").read_text(encoding="utf-8").splitlines()
                if line.strip() and not line.startswith("#")]
    fuzzy_engine = Fuzzy(foods)
    found, info["fuzzy_ms"] = run(fuzzy_engine, queries)
    junk = [hits[0][0] for hits in run(fuzzy_engine, nonsense)[0].values()]

    def fuzzy(cut):
        return {q: [food_id for s, food_id in hits if s >= cut] for q, hits in found.items()}

    def with_fuzzy(cut):
        kept = fuzzy(cut)
        return {q: fill(current[q], kept[q]) for q in current}

    print("fuzzy cut-off: hit@5 on dev and test, share of non-food queries that still show foods")
    for c in np.arange(0.2, 0.81, 0.05).tolist():
        halves = [score([x for x in queries if x["half"] == h], with_fuzzy(c))["hit@5"] for h in ("dev", "test")]
        print(f"  {c:.2f} {halves[0]:>5.0%} {halves[1]:>5.0%} {np.mean([s >= c for s in junk]):>5.0%}")

    # Highest cut-off that is as good as any on dev: shows fewer unrelated foods.
    cuts = [round(c, 2) for c in np.arange(0.2, 0.81, 0.05).tolist()]
    info["fuzzy_cut"] = max(cuts, key=lambda c: (round(score(dev, with_fuzzy(c))["MRR@10"], 4), c))
    variants["fuzzy"] = fuzzy(info["fuzzy_cut"])
    variants["current+fuzzy"] = with_fuzzy(info["fuzzy_cut"])

    if args.model:
        started = time.perf_counter()
        engine = Embedding(foods, args.model)
        info["embed_all_foods_s"] = round(time.perf_counter() - started, 1)
        found_e, info["embedding_ms"] = run(engine, queries)
        embedding = {q: [food_id for _, food_id in hits] for q, hits in found_e.items()}
        variants["embedding"] = embedding
        variants["current+embedding"] = {q: fill(current[q], embedding[q]) for q in current}
        # Fuzzy hits go above meaning hits, so here only close spellings may count as fuzzy hits.
        def all_three(cut):
            kept = with_fuzzy(cut)
            return {q: fill(kept[q], embedding[q]) for q in current}

        info["fuzzy_cut_with_embedding"] = max(
            cuts, key=lambda c: (round(score(dev, all_three(c))["MRR@10"], 4), c))
        variants["current+fuzzy+embedding"] = all_three(info["fuzzy_cut_with_embedding"])
        real = [hits[0][0] for hits in found_e.values()]
        fake = [hits[0][0] for hits in run(engine, nonsense)[0].values()]
        info["embedding_top_score_food"] = [round(float(v), 3) for v in np.percentile(real, [0, 10, 50, 100])]
        info["embedding_top_score_not_food"] = [round(float(v), 3) for v in np.percentile(fake, [0, 50, 90, 100])]

    for name, results in variants.items():
        report(name, queries, results)
    print("\n", info)
    (HERE / "results-variants.json").write_text(json.dumps({"info": info, "variants": variants}, indent=1) + "\n",
                                               encoding="utf-8")


if __name__ == "__main__":
    main()
