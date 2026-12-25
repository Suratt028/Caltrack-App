// A signed token outlives its account. These tests check that it stops working as soon as
// the account is deleted (or an admin demoted), and that the app then returns to sign-in.
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { transformFileSync } = require('@babel/core');
const { startApiServer } = require('./helpers/apiServer');

let api;
let request;
let adminToken;
let guardedRoutes;

// Read from the router, so a route added later is covered without editing this file.
function routesGuardedBy(app, ...guards) {
  return app._router.stack
    .filter(({ route }) => route?.stack.some(({ handle }) => guards.includes(handle.name)))
    .flatMap(({ route }) => Object.keys(route.methods).map((method) => ({
      method: method.toUpperCase(),
      path: route.path,
    })));
}

const fillPath = (routePath, userId) => routePath
  .replace(':userId', userId)
  .replace(':dateKey', '2026-10-20')
  .replace(/:\w+/g, 'a'.repeat(24));

async function createAccount(email, role = 'user') {
  const created = await request('POST', '/api/admin/users', {
    token: adminToken, body: { email, password: 'secret123', role },
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const login = await request('POST', '/api/auth/login', { body: { email, password: 'secret123' } });
  assert.equal(login.status, 200);
  return { id: created.body.user._id, email, token: login.body.user.token, adminToken: login.body.user.adminToken };
}

const removeAccount = async (id, token = adminToken) => {
  assert.equal((await request('DELETE', `/api/admin/users/${id}`, { token })).status, 200);
};

async function assertAllRefused(routes, userId, token) {
  for (const route of routes) {
    const res = await request(route.method, fillPath(route.path, userId), {
      token, body: route.method === 'GET' ? undefined : {},
    });
    assert.equal(res.status, 401, `${route.method} ${route.path}`);
    assert.equal(res.body.code, 'AUTH_REQUIRED', `${route.method} ${route.path}`);
  }
}

const logBody = { dateKey: '2026-10-20', entry: { name: 'Rice', kcal: 200 } };

before(async () => {
  api = await startApiServer();
  request = api.request;
  const login = await request('POST', '/api/admin/login', {
    body: { email: api.env.ADMIN_EMAIL, password: api.env.ADMIN_PASSWORD },
  });
  adminToken = login.body.token;
  const { app } = require('../server');
  guardedRoutes = {
    user: routesGuardedBy(app, 'requireUser', 'requireSelf'),
    admin: routesGuardedBy(app, 'requireAdmin'),
  };
});

after(async () => {
  await api?.stop();
});

describe('user tokens', () => {
  test('a deleted account gets 401 on every signed-in route and leaves no data behind', async () => {
    const victim = await createAccount('victim@caltrack.test');
    const bystander = await createAccount('bystander@caltrack.test');
    const save = (user) => request('POST', `/api/logs/${user.id}`, { token: user.token, body: logBody });
    assert.equal((await save(victim)).status, 200);

    await removeAccount(victim.id);

    assert.equal((await save(victim)).status, 401);
    assert.ok(guardedRoutes.user.length >= 15, `only ${guardedRoutes.user.length} routes found`);
    await assertAllRefused(guardedRoutes.user, victim.id, victim.token);
    for (const name of ['Profile', 'Log', 'WeightLog', 'UserFood', 'ScanImage', 'Ticket']) {
      assert.equal(await api.model(name).countDocuments({ userId: victim.id }), 0, name);
    }

    assert.equal((await save(bystander)).status, 200);
  });

  test('a database error answers 500, not 401, so the app does not sign the user out', async (t) => {
    const user = await createAccount('db-error@caltrack.test');
    t.mock.method(console, 'error', () => {});
    const exists = t.mock.method(api.model('User'), 'exists', async () => { throw new Error('boom'); });
    assert.equal((await request('GET', `/api/logs/${user.id}`, { token: user.token })).status, 500);
    exists.mock.restore();
    assert.equal((await request('GET', `/api/logs/${user.id}`, { token: user.token })).status, 200);
  });

  test('a lost database connection answers 503, not 401', async () => {
    const user = await createAccount('db-down@caltrack.test');
    api.mongoose.connection.emit('disconnected');
    try {
      assert.equal((await request('GET', `/api/logs/${user.id}`, { token: user.token })).status, 503);
      assert.equal((await request('GET', '/api/admin/users', { token: adminToken })).status, 503);
      assert.equal((await request('GET', `/api/logs/${user.id}`, { token: 'forged.token' })).status, 401);
    } finally {
      api.mongoose.connection.emit('reconnected');
    }
    assert.equal((await request('GET', `/api/logs/${user.id}`, { token: user.token })).status, 200);
  });
});

describe('admin tokens', () => {
  test('a deleted admin gets 401 on every admin and signed-in route', async () => {
    const other = await createAccount('deleted-admin@caltrack.test', 'admin');
    assert.equal((await request('GET', '/api/admin/users', { token: other.adminToken })).status, 200);

    await removeAccount(other.id);

    assert.ok(guardedRoutes.admin.length >= 20, `only ${guardedRoutes.admin.length} routes found`);
    await assertAllRefused([...guardedRoutes.admin, ...guardedRoutes.user], other.id, other.adminToken);
  });

  test('a demoted admin loses the admin token but keeps using the app as a user', async () => {
    const other = await createAccount('demoted-admin@caltrack.test', 'admin');
    const demoted = await request('PATCH', `/api/admin/users/${other.id}`, { token: adminToken, body: { role: 'user' } });
    assert.equal(demoted.status, 200);

    await assertAllRefused([...guardedRoutes.admin, ...guardedRoutes.user], other.id, other.adminToken);
    assert.equal((await request('GET', `/api/logs/${other.id}`, { token: other.token })).status, 200);
  });

  // The .env admin can always sign in, so signing in has to give tokens that work.
  for (const [loginPath, tokenOf] of [
    ['/api/admin/login', (body) => body.token],
    ['/api/auth/login', (body) => body.user.adminToken],
  ]) {
    test(`the .env admin removed by another admin is refused until signing in again (${loginPath})`, async () => {
      const other = await createAccount(`other-admin${loginPath.replaceAll('/', '-')}@caltrack.test`, 'admin');
      const envAdmin = await api.model('User').findOne({ email: api.env.ADMIN_EMAIL }).lean();
      await removeAccount(envAdmin._id, other.adminToken);
      assert.equal((await request('GET', '/api/admin/users', { token: adminToken })).status, 401);

      const login = await request('POST', loginPath, {
        body: { email: api.env.ADMIN_EMAIL, password: api.env.ADMIN_PASSWORD },
      });
      assert.equal(login.status, 200);
      adminToken = tokenOf(login.body);
      assert.equal((await request('GET', '/api/admin/users', { token: adminToken })).status, 200);
    });
  }
});

describe('the app on a 401', () => {
  // Loads an ES module from src/ as CommonJS; `stubs` replaces its imports by specifier.
  function loadModule(relativePath, stubs) {
    const { code } = transformFileSync(path.resolve(__dirname, '..', relativePath), {
      plugins: ['@babel/plugin-transform-modules-commonjs'],
    });
    const mod = { exports: {} };
    new Function('module', 'exports', 'require', code)(mod, mod.exports, (specifier) => stubs[specifier]);
    return mod.exports;
  }

  function loadApp(t) {
    const config = { API_BASE_URL: 'http://api.test/api' };
    const atlas = loadModule('src/services/atlasService.js', { '../config': config });
    const vision = loadModule('src/services/aiVisionService.js', {
      '../config': config, './atlasService': atlas, 'expo-image-manipulator': {},
    });
    // AppContext's handler clears the session, which shows the sign-in screen.
    const signOut = t.mock.fn();
    atlas.setUnauthorizedHandler(signOut);
    atlas.setAuthToken('token-of-a-deleted-account');
    t.mock.method(globalThis, 'fetch', async () => new Response('{"code":"AUTH_REQUIRED"}', { status: 401 }));
    return { atlas, vision, signOut };
  }

  test('data requests end the session', async (t) => {
    const { atlas, signOut } = loadApp(t);
    await assert.rejects(atlas.fetchWeights('u1'), { status: 401 });
    assert.equal(signOut.mock.callCount(), 1);
  });

  test('a photo scan ends the session; a guest scan does not', async (t) => {
    const { vision, signOut } = loadApp(t);
    await assert.rejects(vision.analyzeFoodImageTrial('photo'));
    assert.equal(signOut.mock.callCount(), 0);
    await assert.rejects(vision.analyzeFoodImage('photo'), /เข้าสู่ระบบใหม่/);
    assert.equal(signOut.mock.callCount(), 1);
  });

  test('a rejected admin token does not end the user session', async (t) => {
    const { atlas, signOut } = loadApp(t);
    await assert.rejects(atlas.fetchAllTickets('admin-token'), { status: 401 });
    assert.equal(signOut.mock.callCount(), 0);
  });
});
