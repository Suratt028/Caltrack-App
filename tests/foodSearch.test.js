// GET /api/foods/search against an in-memory MongoDB: ranking happens before
// the limit, and aliases/spellings reach the table names.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApiServer } = require('./helpers/apiServer');

const complete = { kcal: 100, protein_g: 5, fat_g: 3, carbAvailable_g: 12 };

describe('food search', () => {
  let api;

  before(async () => {
    api = await startApiServer();
    const Food = api.model('Food');
    // 40 rows that merely contain the query, inserted before the exact match,
    // so a limit applied before ranking would never see the exact row.
    const filler = Array.from({ length: 40 }, (_, i) => ({
      foodId: `fill-${i}`,
      nameTh: `ข้าวราดไข่เจียวสูตร${i}`,
      nameEn: `Rice with omelette ${i}`,
      ...complete,
    }));
    await Food.insertMany([
      ...filler,
      { foodId: 'omelette-incomplete', nameTh: 'ไข่เจียว, ทอดกรอบ', nameEn: 'Omelette, crispy', kcal: null },
      { foodId: 'omelette', nameTh: 'ไข่เจียว', nameEn: 'Omelette', ...complete },
      { foodId: 'rice-steamed', nameTh: 'ข้าวเจ้า, นึ่ง', nameEn: 'Rice, white, steamed', foodGroupTh: 'ธัญพืชและผลิตภัณฑ์', ...complete },
      { foodId: 'kaprao-inmu', nameTh: 'กระเพราไก่', nameEn: 'Stir-fried chicken with holy basil', ...complete },
      { foodId: 'tomyum', nameTh: 'ต้มยำ, กุ้ง', nameEn: 'Tom yum, shrimp', ...complete },
      { foodId: 'fried-rice', nameTh: 'ข้าวผัดหมู', nameEn: 'Fried rice with pork', ...complete },
      { foodId: 'mackerel', nameTh: 'ปลาทู, สด, ทอด', nameEn: 'Mackerel, fried', ...complete },
      { foodId: 'ham', nameTh: 'แฮม, หมู, ดิบ', nameEn: 'Ham', ...complete },
      { foodId: 'pork', nameTh: 'หมู, เนื้อ, ดิบ', nameEn: 'Pork, raw', ...complete },
      { foodId: 'mackerel-copy', nameTh: 'ปลาทู, สด, ทอด', nameEn: 'Mackerel, fried', duplicateOf: 'mackerel', ...complete },
      { foodId: 'bun', nameTh: 'ซาลาเปา, ไส้หมูสับ', nameEn: 'Steamed bun, minced pork', ...complete },
      { foodId: 'yogurt', nameTh: 'โยเกิร์ต, รสธรรมชาติ', nameEn: 'Yogurt, plain', ...complete },
      { foodId: 'bun-copy', nameTh: 'ซาลาเปา, ไส้หมูสับ', nameEn: 'Steamed bun', duplicateOf: 'bun', ...complete },
      { foodId: 'kaprao-rice', nameTh: 'ข้าวราดผัดกะเพราไก่', nameEn: 'Rice topped with basil chicken', ...complete },
    ]);
  });

  after(async () => {
    await api?.stop();
  });

  const search = async (q, limit = 5) => {
    const res = await api.request('GET', `/api/foods/search?q=${encodeURIComponent(q)}&limit=${limit}`);
    assert.equal(res.status, 200);
    // Similar spellings have their own test; here only real matches count.
    return res.body.results.filter((food) => food.matchType !== 'fuzzy').map((food) => food.foodId);
  };

  test('the best match is kept when hits exceed the limit', async () => {
    const ids = await search('ไข่เจียว', 5);
    assert.equal(ids.length, 5);
    assert.equal(ids[0], 'omelette');
  });

  test('everyday names and other spellings find the table rows', async () => {
    assert.equal((await search('ข้าวสวย'))[0], 'rice-steamed');
    const kaprao = await search('กะเพราไก่');
    assert.ok(kaprao.includes('kaprao-inmu') && kaprao.includes('kaprao-rice'));
    assert.ok((await search('กระเพราไก่')).includes('kaprao-rice'));
  });

  test('English search still works', async () => {
    assert.equal((await search('omelette'))[0], 'omelette');
  });

  test('spaces and commas in either name do not hide a match', async () => {
    assert.equal((await search('ต้มยำกุ้ง'))[0], 'tomyum');
    assert.equal((await search('ข้าวผัด หมู'))[0], 'fried-rice');
  });

  test('one whole-name hit does not hide rows holding every word', async () => {
    assert.deepEqual(await search('หมูดิบ'), ['ham', 'pork']);
  });

  test('when the whole name is not found, rows holding every word are', async () => {
    assert.deepEqual(await search('ปลาทูทอด'), ['mackerel']);
    assert.deepEqual(await search('rice fried'), ['fried-rice']);
    assert.deepEqual(await search('ปลาทูนึ่ง'), []);
  });

  test('a duplicate row is hidden from search but still opens by id', async () => {
    assert.deepEqual(await search('ปลาทู'), ['mackerel']);
    const res = await api.request('GET', '/api/foods/mackerel-copy');
    assert.equal(res.body.food.foodId, 'mackerel-copy');
  });

  test('odd query strings are handled instead of failing or returning everything', async () => {
    for (const qs of ['q=a&q=b', 'q[x]=1', 'q=', `q=${encodeURIComponent(' ,. ')}`]) {
      const res = await api.request('GET', `/api/foods/search?${qs}`);
      assert.equal(res.status, 200, qs);
      assert.deepEqual(res.body, { results: [], count: 0 }, qs);
    }
    assert.equal((await search('ไข่เจียว', -5)).length, 1);
    assert.equal((await search('ไข่เจียว', 'abc')).length, 20);
  });

  describe('similar spellings', () => {
    const raw = async (q, limit = 20) => (await api.request('GET', `/api/foods/search?q=${encodeURIComponent(q)}&limit=${limit}`)).body.results;

    test('a misspelled name finds the food, marked as similar', async () => {
      for (const [q, id] of [['ซาละเปา', 'bun'], ['โยเกิต', 'yogurt']]) {
        const [first] = await raw(q);
        assert.equal(first?.foodId, id, q);
        assert.equal(first.matchType, 'fuzzy', q);
      }
      assert.ok(!(await raw('ซาละเปา')).some((food) => food.foodId === 'bun-copy'));
    });

    test('real matches stay first, unmarked, and are not repeated', async () => {
      const foods = await raw('ไข่เจียว', 100);
      const firstSimilar = foods.findIndex((food) => food.matchType === 'fuzzy');
      const real = firstSimilar === -1 ? foods : foods.slice(0, firstSimilar);
      assert.equal(real[0].foodId, 'omelette');
      assert.ok(foods.slice(real.length).every((food) => food.matchType === 'fuzzy'));
      assert.equal(new Set(foods.map((food) => food.foodId)).size, foods.length);
    });

    test('no more than limit, and nothing for words that are not food', async () => {
      assert.equal((await raw('ซาละเปา', 1)).length, 1);
      assert.deepEqual(await raw('รถยนต์'), []);
    });

    test('foods added or deleted in the admin console are found or gone at once', async () => {
      const login = await api.request('POST', '/api/admin/login', { body: { email: api.env.ADMIN_EMAIL, password: api.env.ADMIN_PASSWORD } });
      const { token } = login.body;
      assert.deepEqual(await raw('คาปูชิโน่'), []);
      const added = await api.request('POST', '/api/admin/foods', { token, body: { foodId: 'capp', nameTh: 'คาปูชิโน, ร้อน', ...complete } });
      assert.equal(added.status, 201);
      assert.equal((await raw('คาปูชิโน่'))[0]?.foodId, 'capp');
      await api.request('DELETE', '/api/admin/foods/capp', { token });
      assert.deepEqual(await raw('คาปูชิโน่'), []);
    });
  });
});
