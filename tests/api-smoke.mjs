// Run only against your own development server: node tests/api-smoke.mjs
// If MongoDB is connected, one explicitly named test record will be saved.
import assert from 'node:assert/strict';
const base = process.env.INKVERSE_TEST_URL || 'http://localhost:5000';
async function request(path, body) {
  const res = await fetch(base + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
}
const world = { name: 'API smoke test (safe to remove from DB)', width: 24, height: 24, map: Array(576).fill(0), start: { x: 4, y: 4 }, goal: { x: 19, y: 19 }, coins: [] };
const health = await request('/api/health'); assert.equal(health.status, 200);
const route = await request('/api/route', world); assert.equal(route.status, 200); assert.equal(route.data.reachable, true); assert.deepEqual(route.data.path.at(-1), world.goal);
const invalid = await request('/api/route', { ...world, map: [2] }); assert.equal(invalid.status, 400);
const missing = await request('/api/unknown'); assert.equal(missing.status, 404);
if (health.data.database === 'connected') {
  const saved = await request('/api/worlds', world); assert.equal(saved.status, 201);
  const loaded = await request('/api/worlds/' + saved.data._id); assert.equal(loaded.status, 200); assert.deepEqual(loaded.data.map, world.map);
  const list = await request('/api/worlds'); assert.equal(list.status, 200); assert.ok(list.data.some(x => x._id === saved.data._id));
  console.log('PASS: MongoDB create, read, list; test record:', saved.data._id);
} else { const res = await request('/api/worlds'); assert.equal(res.status, 503); console.log('SKIP: MongoDB round trip (database offline). Offline response verified.'); }
console.log('PASS: health, route, invalid input, unknown endpoint');
