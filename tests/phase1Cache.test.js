const test = require('node:test');
const assert = require('node:assert/strict');
const { transformFileSync } = require('@babel/core');
const path = require('node:path');

function setup() {
  const disk = new Map();
  const storage = {
    multiGet: async keys => keys.map(key => [key, disk.get(key)]),
    multiRemove: async keys => keys.forEach(key => disk.delete(key)),
    setItem: async (key, value) => disk.set(key, value),
    removeItem: async key => disk.delete(key),
    getItem: async key => disk.get(key),
  };
  const mocks = {
    'react-native': {},
    '@react-native-community/netinfo': {},
    '@react-native-async-storage/async-storage': storage,
    '../services/atlasService': { mapRemoteProfile: p => p },
    '../utils/calculations': {},
    './userDataTransforms': { toCompleteProfile: () => null },
  };
  function load(file) {
    const source = transformFileSync(path.resolve(__dirname, '../src/data', file), {
      plugins: ['@babel/plugin-transform-modules-commonjs'],
    }).code;
    const exports = {};
    new Function('exports', 'require', source)(exports, name => mocks[name] || require(name));
    return exports;
  }
  const { queryClient: client, queryPersister: persister } = load('queryClient.js');
  const ops = load('userDataQueries.js');
  const keys = ops.legacyUserDataKeys('a');
  const migrate = () => ops.migrateLegacyUserCache(client, { id: 'a' });
  return { disk, storage, client, persister, keys, migrate };
}

const weights = { '2026-01-01': 61 };
const key = ['user', 'a', 'weights'];

test('only owned valid data moves and can be restored', async () => {
  const { disk, keys, migrate, persister, client } = setup();
  disk.set('@caltrack/logs', '{}');
  disk.set('@caltrack/users/b/weights', '{}');
  disk.set(keys.weights, JSON.stringify(weights));
  disk.set(keys.profile, '{}');
  await migrate();
  assert.equal(client.getQueryData(['user', 'a', 'logs']), undefined);
  assert.equal(disk.has(keys.weights), false);
  assert.ok(disk.has(keys.profile) && disk.has('@caltrack/logs') && disk.has('@caltrack/users/b/weights'));
  const snapshot = await persister.restoreClient();
  assert.deepEqual(snapshot.clientState.queries.map(q => q.state.data), [weights]);
});

test('failed persist retains source and retry completes', async () => {
  const { disk, keys, migrate, storage } = setup();
  disk.set(keys.weights, JSON.stringify(weights));
  const write = storage.setItem;
  storage.setItem = async () => { throw new Error('full'); };
  await migrate();
  assert.ok(disk.has(keys.weights));
  storage.setItem = write;
  await migrate();
  assert.equal(disk.has(keys.weights), false);
});

test('preserves conflicting and malformed sources', async () => {
  const { disk, keys, migrate, client } = setup();
  client.setQueryData(key, {});
  disk.set(keys.weights, JSON.stringify(weights));
  disk.set(keys.logs, '{"bad":null}');
  await migrate();
  assert.deepEqual(client.getQueryData(key), {});
  assert.ok(disk.has(keys.logs) && disk.has(keys.weights));
});

test('logout invalidates pending legacy read and queued save', async () => {
  const { disk, keys, migrate, client, persister } = setup();
  disk.set(keys.weights, JSON.stringify(weights));
  await Promise.all([migrate(), persister.persistClient({}), persister.removeClient()]);
  assert.equal(client.getQueryData(key), undefined);
  assert.equal(await persister.restoreClient(), undefined);
  assert.ok(disk.has(keys.weights));
});
