// Records what today's food search returns for every test query, by calling the
// real GET /api/foods/search on a throwaway in-memory MongoDB with data/foods.json.
// Never touches the real database. Run from the repo root:
//   node ml/search/run-current.js [output file, default results-now.json]
// results-current.json is the search before the fuzzy fallback; run-variants.py builds on it.
const fs = require('fs');
const path = require('path');
const { startApiServer } = require('../../tests/helpers/apiServer');

const TOP = 20; // what the app asks for (useFoodSearch.js)
const OUTPUT = path.resolve(process.argv[2] || path.join(__dirname, 'results-now.json'));
const read = (file) => fs.readFileSync(path.join(__dirname, file), 'utf8');

(async () => {
  const foods = JSON.parse(read('../../data/foods.json'));
  const queries = read('queries.txt').split(/\r?\n/)
    .filter((line) => line.trim() && !line.startsWith('#'))
    .map((line) => line.split(' | ')[0].trim());

  const api = await startApiServer();
  try {
    await api.model('Food').insertMany(foods);
    const results = {};
    const times = [];
    for (const q of queries) {
      const started = performance.now();
      const res = await api.request('GET', `/api/foods/search?q=${encodeURIComponent(q)}&limit=${TOP}`);
      times.push(performance.now() - started);
      if (res.status !== 200) throw new Error(`"${q}": HTTP ${res.status}`);
      results[q] = res.body.results.map((food) => food.foodId);
    }
    times.sort((a, b) => a - b);
    const medianMs = Math.round(times[Math.floor(times.length / 2)] * 10) / 10;
    fs.writeFileSync(OUTPUT,
      `${JSON.stringify({ foods: foods.length, medianMs, results }, null, 1)}\n`);
    console.log(`${queries.length} queries, median ${medianMs} ms`);
  } finally {
    await api.stop();
  }
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
