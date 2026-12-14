import test from 'node:test';
import assert from 'node:assert/strict';
import { scanPixels, components } from '../shared/vision.js';
import { clearance, findPath, nearestFree, prepareWorld, movePlayer, pointIndex } from '../shared/navigation.js';
import { validateWorld } from '../shared/validation.js';
function image(w, h, background = [240, 240, 240]) {
    const rgba = new Uint8ClampedArray(w * h * 4);
    function paint(x0, y0, x1, y1, color) { for (let y = y0; y < y1; y++)
        for (let x = x0; x < x1; x++) {
            if (x < 0 || y < 0 || x >= w || y >= h)
                continue;
            rgba.set([...color, 255], (y * w + x) * 4);
        } }
    paint(0, 0, w, h, background);
    return { rgba, paint, w, h };
}
function room(w = 32, h = 32) { return { width: w, height: h, map: Array(w * h).fill(0) }; }
function wall(world, x, y) { world.map[y * world.width + x] = 1; }
function validWorld() { return { ...room(), name: 'Test world', start: { x: 5, y: 5 }, goal: { x: 26, y: 26 }, coins: [{ x: 15, y: 15 }] }; }
test('clean maze: thick black strokes detected, paper remains floor', () => {
    const a = image(80, 80);
    a.paint(15, 15, 20, 65, [10, 10, 10]);
    const s = scanPixels(a.rgba, a.w, a.h, { crop: false });
    assert.equal(s.map[35 * 80 + 17], 1);
    assert.equal(s.map[35 * 80 + 35], 0);
    assert.ok(s.wallCount > 100 && s.wallCount < 600);
});
test('adaptive threshold works on dim paper and removes one-pixel ruling', () => {
    const a = image(100, 100, [115, 115, 115]);
    for (let y = 10; y < 100; y += 10)
        a.paint(0, y, 100, y + 1, [75, 75, 75]);
    a.paint(40, 20, 46, 80, [16, 16, 16]);
    const s = scanPixels(a.rgba, a.w, a.h, { crop: false });
    assert.equal(s.map[55 * 100 + 43], 1);
    assert.equal(s.map[50 * 100 + 20], 0);
    assert.equal(s.map[55 * 100 + 20], 0);
});
test('color markers are independently recognized and do not become walls', () => {
    const a = image(100, 100);
    a.paint(12, 12, 19, 19, [15, 160, 65]);
    a.paint(75, 75, 82, 82, [220, 45, 40]);
    a.paint(35, 35, 42, 42, [220, 175, 10]);
    const s = scanPixels(a.rgba, a.w, a.h, { crop: false });
    assert.deepEqual(s.markers.start, { x: 15, y: 15 });
    assert.deepEqual(s.markers.goal, { x: 78, y: 78 });
    assert.deepEqual(s.markers.coins, [{ x: 38, y: 38 }]);
    assert.equal(s.wallCount, 0);
});
test('crop retains geometry and removes distant small marks', () => {
    const a = image(100, 100);
    a.paint(30, 30, 40, 65, [0, 0, 0]);
    a.paint(85, 85, 87, 87, [0, 0, 0]);
    const s = scanPixels(a.rgba, a.w, a.h);
    assert.ok(s.width < 45);
    assert.ok(s.height < 65);
    assert.ok(s.wallCount >= 300);
    assert.ok(s.diagnostics.removed >= 1);
});
test('gap repair closes small interruptions', () => {
    const a = image(90, 90);
    a.paint(30, 20, 35, 40, [0, 0, 0]);
    a.paint(30, 42, 35, 65, [0, 0, 0]);
    const s = scanPixels(a.rgba, a.w, a.h, { crop: false, repair: 2 });
    assert.equal(s.map[40 * 90 + 32], 1);
});
test('object mode detects filled silhouette interiors', () => {
    const a = image(80, 80);
    a.paint(15, 15, 60, 60, [20, 20, 20]);
    const s = scanPixels(a.rgba, a.w, a.h, { mode: 'objects', crop: false });
    assert.equal(s.map[35 * 80 + 35], 1);
});
test('blank scan is not treated as solid obstacle', () => { const a = image(24, 24, [100, 100, 100]); const s = scanPixels(a.rgba, a.w, a.h); assert.equal(s.wallCount, 0); });
test('bad scan dimensions rejected', () => assert.throws(() => scanPixels(new Uint8Array(5), 10, 10), /dimensions/));
test('connected components preserve separated shapes', () => { const a = new Uint8Array(16); a[0] = 1; a[5] = 1; a[15] = 1; assert.equal(components(a, 4, 4).length, 2); });
test('clearance accounts for player radius and map boundary', () => { const w = room(); wall(w, 16, 16); const f = clearance(w); assert.equal(f[0], 0); assert.equal(f[pointIndex(w, { x: 13, y: 16 })], 0); assert.equal(f[pointIndex(w, { x: 12, y: 16 })], 1); });
test('A* traverses an opening and does not cross walls', () => { const w = room(40, 40); for (let y = 0; y < 28; y++)
    wall(w, 20, y); const f = clearance(w), r = findPath(w, { x: 8, y: 8 }, { x: 32, y: 8 }, f); assert.ok(r.path.length > 24); assert.ok(r.path.some(p => p.y >= 31)); assert.ok(r.path.every(p => f[pointIndex(w, p)])); assert.deepEqual(r.path.at(-1), { x: 32, y: 8 }); });
test('A* reports unreachable destination', () => { const w = room(); for (let y = 0; y < 32; y++)
    wall(w, 16, y); assert.equal(findPath(w, { x: 5, y: 5 }, { x: 26, y: 26 }).path.length, 0); });
test('A* prevents diagonal corner cutting', () => { const w = room(12, 12); const f = new Uint8Array(144); f[5 * 12 + 5] = 1; f[6 * 12 + 6] = 1; assert.equal(findPath(w, { x: 5, y: 5 }, { x: 6, y: 6 }, f).path.length, 0); });
test('A* distance is correct in empty space', () => { const r = findPath(room(), { x: 5, y: 5 }, { x: 10, y: 8 }); assert.ok(Math.abs(r.distance - (2 + 3 * Math.SQRT2)) < 1e-9); });
test('manual movement cannot tunnel through a wall even with a large step', () => { const w = room(); for (let y = 0; y < 32; y++)
    wall(w, 16, y); const p = movePlayer(w, clearance(w), { x: 5, y: 10 }, 22, 0); assert.ok(p.x < 13); assert.equal(p.blocked, true); });
test('autopilot waypoints can be followed by the same collision engine', () => { const w = room(40, 40); for (let y = 0; y < 28; y++)
    wall(w, 20, y); const f = clearance(w), r = findPath(w, { x: 8, y: 8 }, { x: 32, y: 8 }, f); let p = r.path[0]; for (const q of r.path.slice(1)) {
    const n = movePlayer(w, f, p, q.x - p.x, q.y - p.y);
    assert.ok(Math.hypot(n.x - q.x, n.y - q.y) < 1e-6);
    p = n;
} assert.ok(Math.hypot(p.x - 32, p.y - 8) < 1e-6); });
test('automatic endpoints are on safe floor and reachable', () => { const w = room(); const prepared = prepareWorld({ ...w, markers: {} }); assert.ok(prepared.start); assert.ok(prepared.goal); assert.ok(findPath(prepared, prepared.start, prepared.goal).path.length); });
test('fully blocked map has no valid spawn', () => { const w = room(); w.map.fill(1); assert.equal(nearestFree(w, clearance(w), { x: 10, y: 10 }), null); assert.equal(prepareWorld(w).start, null); });
test('valid world data survives round trip', () => { const w = validWorld(); assert.deepEqual(validateWorld(JSON.parse(JSON.stringify(w))), w); });
test('server validation rejects nonbinary data and missing endpoints', () => { const w = validWorld(); w.map[0] = 9; assert.throws(() => validateWorld(w), /binary/); assert.throws(() => validateWorld({ ...validWorld(), start: null }), /Start/); });
test('server validation rejects markers inside walls and oversized names', () => { const w = validWorld(); wall(w, 5, 5); assert.throws(() => validateWorld(w), /Start/); assert.throws(() => validateWorld({ ...validWorld(), name: 'a'.repeat(81) }), /Name/); });
