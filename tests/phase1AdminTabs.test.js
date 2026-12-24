const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');
const { createAdminSession } = require('../src/screens/Admin/adminSession');

const { code } = transformFileSync(require.resolve('../src/components/admin/AdminCommon'), {
  babelrc: false, configFile: false,
  plugins: ['@babel/plugin-transform-react-jsx', '@babel/plugin-transform-modules-commonjs'],
});

function mockCommon(fetchWithTimeout, react = {}) {
  const exports = {};
  const mocks = {
    react,
    '../../services/atlasService': { fetchWithTimeout },
    '../../config': { API_BASE_URL: 'mock' },
  };
  new Function('require', 'exports', code)(name => mocks[name] || {}, exports);
  return exports;
}

for (const [path, options] of [
  ['/admin/scan-logs'], ['/admin/ai-scan-config'], ['/admin/announcements'],
  ['/admin/system-settings'], ['/admin/reports'], ['/admin/export/user-foods.csv', { download: true }],
  ['/tickets'], ['/tickets/example', { method: 'PATCH' }], ['/tickets/example', { method: 'DELETE' }],
]) {
  test('expire on 401 ' + (options?.method || 'GET') + ' ' + path, async () => {
    let expired = 0;
    const { adminRequest } = mockCommon(async (url, init) => {
      assert.equal(url, 'mock' + path);
      assert.equal(init.headers.Authorization, 'Bearer fake');
      assert.equal(init.method, options?.method);
      return { ok: false, status: 401, json: async () => null };
    });
    const session = createAdminSession('fake', adminRequest, () => expired++);
    await assert.rejects(adminRequest(path, session, options), { status: 401 });
    assert.equal(expired, 1);
    assert.equal(session.isActive(), false);
  });
}

test('logout while reading export discards blob', async () => {
  const started = Promise.withResolvers();
  const pending = Promise.withResolvers();
  const { adminRequest } = mockCommon(async () => ({
    ok: true, blob() { started.resolve(); return pending.promise; },
  }));
  const session = createAdminSession('fake', adminRequest, assert.fail);
  const result = session.request('/admin/export/foods.json', { download: true });
  await started.promise;
  session.close();
  pending.resolve('mock blob');
  await assert.rejects(result, /closed/);
});

test('unmount disables tab effects without closing session', () => {
  let cleanup;
  const { useAdminTabActive } = mockCommon(assert.fail, {
    useRef: current => ({ current }),
    useLayoutEffect: setup => { cleanup = setup(); },
  });
  const session = createAdminSession('fake', assert.fail, assert.fail);
  const active = useAdminTabActive(session);
  assert.equal(active(), true);
  cleanup();
  assert.equal(active(), false);
  assert.equal(session.isActive(), true);
});
