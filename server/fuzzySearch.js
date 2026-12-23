// Finds foods whose name looks like a misspelled query ("ซาละเปา" → "ซาลาเปา").
//
// Names and the query are cut into pieces of 2-3 letters. A name scores by how much of
// the query's pieces it holds, rare pieces counting more, plus a little for being about
// the same length. Measured in docs/search-model.md; ml/search/run-variants.py is the
// same formula in Python. Pure functions only; server.js loads the foods.

// Share of the query found in the name, and closeness in length (Dice).
const QUERY_WEIGHT = 0.7;
const DICE_WEIGHT = 0.3;
// Lower finds more typos but also shows foods for words that aren't food. At 0.40 about
// 1 in 10 of those still do. A starting point, picked on 100 test queries.
const MIN_SCORE = 0.4;

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/\u0e4d\u0e32/g, '\u0e33') // sara am typed as two keys
    .replace(/\u0e33([\u0e48-\u0e4b])/g, '$1\u0e33') // tone mark typed after sara am
    .replace(/[\s,()./\-+]+/g, '');
}

/** Map of piece → how often it occurs; ^ and $ mark the ends of the name. */
function pieces(text) {
  const marked = `^${normalize(text)}$`;
  const counts = new Map();
  for (const size of [2, 3]) {
    for (let i = 0; i + size <= marked.length; i += 1) {
      const piece = marked.slice(i, i + size);
      counts.set(piece, (counts.get(piece) || 0) + 1);
    }
  }
  return counts;
}

/**
 * Prepares foods ({ foodId, nameTh, nameEn }) for searching. The Thai and English
 * names count as separate names of one food, and the better one decides.
 * Returns search(query, limit) → [{ foodId, score }], best first.
 */
function buildFuzzyIndex(foods, { minScore = MIN_SCORE } = {}) {
  const names = []; // { food: index in foods, weight }
  const postings = new Map(); // piece → [name index, count, name index, count, …]
  foods.forEach((food, foodIndex) => {
    for (const name of [food.nameTh, food.nameEn]) {
      if (!normalize(name)) continue;
      const nameIndex = names.push({ food: foodIndex, weight: 0 }) - 1;
      for (const [piece, count] of pieces(name)) {
        if (!postings.has(piece)) postings.set(piece, []);
        postings.get(piece).push(nameIndex, count);
      }
    }
  });
  const rarity = new Map();
  let rarest = 1; // also used for pieces no name has
  for (const [piece, list] of postings) {
    const value = Math.log(names.length / (list.length / 2)) + 1;
    rarity.set(piece, value);
    rarest = Math.max(rarest, value);
    for (let i = 0; i < list.length; i += 2) names[list[i]].weight += value * list[i + 1];
  }

  return function search(query, limit = 20) {
    if (!normalize(query) || !names.length) return [];
    const shared = new Float64Array(names.length);
    let total = 0;
    for (const [piece, count] of pieces(query)) {
      const value = rarity.get(piece) ?? rarest;
      total += value * count;
      const list = postings.get(piece) || [];
      for (let i = 0; i < list.length; i += 2) shared[list[i]] += value * Math.min(count, list[i + 1]);
    }
    const best = new Map(); // food index → score
    shared.forEach((sum, nameIndex) => {
      if (!sum) return;
      const { food, weight } = names[nameIndex];
      const score = QUERY_WEIGHT * (sum / total) + DICE_WEIGHT * ((2 * sum) / (total + weight));
      if (score >= minScore && score > (best.get(food) || 0)) best.set(food, score);
    });
    return [...best]
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, limit)
      .map(([food, score]) => ({ foodId: String(foods[food].foodId), score }));
  };
}

module.exports = { buildFuzzyIndex, normalize, MIN_SCORE };
