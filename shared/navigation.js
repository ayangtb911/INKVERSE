export const PLAYER_RADIUS = 3;
export const pointIndex = (world, p) => p.y * world.width + p.x;
export function clearance(world, r = PLAYER_RADIUS) {
    const { width: w, height: h, map } = world, s = w + 1, ii = new Int32Array(s * (h + 1)), out = new Uint8Array(w * h);
    for (let y = 1; y <= h; y++) {
        let row = 0;
        for (let x = 1; x <= w; x++) {
            row += map[(y - 1) * w + x - 1];
            ii[y * s + x] = ii[(y - 1) * s + x] + row;
        }
    }
    for (let y = r; y < h - r; y++)
        for (let x = r; x < w - r; x++) {
            const a = x - r, b = y - r, c = x + r + 1, d = y + r + 1;
            out[y * w + x] = ii[d * s + c] - ii[b * s + c] - ii[d * s + a] + ii[b * s + a] === 0 ? 1 : 0;
        }
    return out;
}
export function nearestFree(world, free, p) {
    let best = null, d = Infinity;
    for (let i = 0; i < free.length; i++)
        if (free[i]) {
            const x = i % world.width, y = Math.floor(i / world.width), v = (x - p.x) ** 2 + (y - p.y) ** 2;
            if (v < d) {
                d = v;
                best = { x, y };
            }
        }
    return best;
}
export function neighbors(i, w, h, free) {
    const x = i % w, y = Math.floor(i / w), out = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h)
            continue;
        const n = ny * w + nx;
        if (!free[n])
            continue;
        if (dx && dy && (!free[y * w + nx] || !free[ny * w + x]))
            continue;
        out.push([n, dx && dy ? Math.SQRT2 : 1]);
    }
    return out;
}
export function reachability(world, free, start) {
    const distances = new Int32Array(free.length).fill(-1);
    if (!start)
        return { distances, farthest: null, count: 0 };
    const first = pointIndex(world, start), q = [first];
    distances[first] = 0;
    let far = first;
    for (let k = 0; k < q.length; k++) {
        const i = q[k];
        if (distances[i] > distances[far])
            far = i;
        for (const [n] of neighbors(i, world.width, world.height, free))
            if (distances[n] < 0) {
                distances[n] = distances[i] + 1;
                q.push(n);
            }
    }
    return { distances, farthest: { x: far % world.width, y: Math.floor(far / world.width) }, count: q.length };
}
export function prepareWorld(scan) {
    const world = { width: scan.width, height: scan.height, map: Array.from(scan.map) }, free = clearance(world), markers = scan.markers || {};
    const start = nearestFree(world, free, markers.start || { x: world.width * .15, y: world.height * .15 });
    const reach = reachability(world, free, start);
    const goal = markers.goal ? nearestFree(world, free, markers.goal) : reach.farthest;
    const coins = (markers.coins || []).map(p => nearestFree(world, free, p)).filter(p => p && reach.distances[pointIndex(world, p)] >= 0);
    // Place optional checkpoints on reachable floor when there were no yellow markers.
    if (!coins.length && start && goal) {
        const route = findPath(world, start, goal, free).path;
        for (const f of [.25, .5, .75])
            if (route.length > 20)
                coins.push(route[Math.floor((route.length - 1) * f)]);
    }
    return { ...world, start, goal, coins: [...new Map(coins.map(p => [pointIndex(world, p), p])).values()] };
}
class Heap {
    items = [];
    push(value) { const a = this.items; a.push(value); let i = a.length - 1; while (i) {
        const p = (i - 1) >> 1;
        if (a[p].f <= value.f)
            break;
        a[i] = a[p];
        i = p;
    } a[i] = value; }
    pop() { const a = this.items, first = a[0], last = a.pop(); if (a.length) {
        let i = 0;
        while (i * 2 + 1 < a.length) {
            let c = i * 2 + 1;
            if (c + 1 < a.length && a[c + 1].f < a[c].f)
                c++;
            if (a[c].f >= last.f)
                break;
            a[i] = a[c];
            i = c;
        }
        a[i] = last;
    } return first; }
    get length() { return this.items.length; }
}
export function findPath(world, start, goal, free = clearance(world)) {
    const w = world.width, h = world.height, n = w * h;
    const valid = p => p && Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.x < w && p.y >= 0 && p.y < h && free[pointIndex(world, p)];
    if (!valid(start) || !valid(goal))
        return { path: [], visited: [], distance: 0 };
    const s = pointIndex(world, start), g = pointIndex(world, goal), cost = new Float64Array(n).fill(Infinity), parent = new Int32Array(n).fill(-1), closed = new Uint8Array(n), heap = new Heap(), visited = [];
    const heuristic = i => { const dx = Math.abs(i % w - goal.x), dy = Math.abs(Math.floor(i / w) - goal.y); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };
    cost[s] = 0;
    heap.push({ i: s, f: heuristic(s) });
    while (heap.length) {
        const { i } = heap.pop();
        if (closed[i])
            continue;
        closed[i] = 1;
        visited.push(i);
        if (i === g) {
            const path = [];
            for (let p = g; p !== -1; p = parent[p])
                path.push({ x: p % w, y: Math.floor(p / w) });
            return { path: path.reverse(), visited, distance: cost[g] };
        }
        for (const [j, step] of neighbors(i, w, h, free)) {
            const c = cost[i] + step;
            if (!closed[j] && c < cost[j]) {
                cost[j] = c;
                parent[j] = i;
                heap.push({ i: j, f: c + heuristic(j) });
            }
        }
    }
    return { path: [], visited, distance: 0 };
}
export function movePlayer(world, free, player, dx, dy) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * 2));
    let x = player.x, y = player.y, blocked = false;
    const valid = (a, b) => { const ix = Math.round(a), iy = Math.round(b); return ix >= 0 && iy >= 0 && ix < world.width && iy < world.height && free[iy * world.width + ix]; };
    for (let i = 0; i < steps; i++) {
        const nx = x + dx / steps, ny = y + dy / steps;
        if (valid(nx, y) && valid(x, ny) && valid(nx, ny)) {
            x = nx;
            y = ny;
        }
        else {
            blocked = true;
            if (valid(nx, y))
                x = nx;
            if (valid(x, ny))
                y = ny;
        }
    }
    return { x, y, blocked };
}
