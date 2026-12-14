// All coordinates use row-major pixel grids; 1 = wall, 0 = floor.
export const MAX_SIDE = 384;
export const DEFAULT_SCAN = { sensitivity: 50, cleanup: 50, repair: 2, crop: true, mode: 'drawing' };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function integralOf(gray, w, h) {
    const stride = w + 1, out = new Float64Array(stride * (h + 1));
    for (let y = 1; y <= h; y++) {
        let sum = 0;
        for (let x = 1; x <= w; x++) {
            sum += gray[(y - 1) * w + x - 1];
            out[y * stride + x] = out[(y - 1) * stride + x] + sum;
        }
    }
    return out;
}
function localMean(ii, w, h, x, y, r) {
    const s = w + 1, a = Math.max(0, x - r), b = Math.max(0, y - r), c = Math.min(w, x + r + 1), d = Math.min(h, y + r + 1);
    return (ii[d * s + c] - ii[b * s + c] - ii[d * s + a] + ii[b * s + a]) / ((c - a) * (d - b));
}
export function components(mask, w, h) {
    const seen = new Uint8Array(mask.length), groups = [];
    for (let i = 0; i < mask.length; i++) {
        if (!mask[i] || seen[i])
            continue;
        const cells = [i];
        seen[i] = 1;
        let left = w, right = 0, top = h, bottom = 0, sx = 0, sy = 0;
        for (let j = 0; j < cells.length; j++) {
            const p = cells[j], x = p % w, y = Math.floor(p / w);
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
            sx += x;
            sy += y;
            for (let dy = -1; dy <= 1; dy++)
                for (let dx = -1; dx <= 1; dx++) {
                    const nx = x + dx, ny = y + dy;
                    if (nx < 0 || ny < 0 || nx >= w || ny >= h)
                        continue;
                    const n = ny * w + nx;
                    if (mask[n] && !seen[n]) {
                        seen[n] = 1;
                        cells.push(n);
                    }
                }
        }
        groups.push({ cells, left, right, top, bottom, x: Math.round(sx / cells.length), y: Math.round(sy / cells.length) });
    }
    return groups;
}
function morphology(src, w, h, r, dilate) {
    if (!r)
        return src.slice();
    const out = new Uint8Array(src.length);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            let value = dilate ? 0 : 1;
            outer: for (let dy = -r; dy <= r; dy++)
                for (let dx = -r; dx <= r; dx++) {
                    const nx = clamp(x + dx, 0, w - 1), ny = clamp(y + dy, 0, h - 1), p = src[ny * w + nx];
                    if (dilate ? p : !p) {
                        value = dilate ? 1 : 0;
                        break outer;
                    }
                }
            out[y * w + x] = value;
        }
    return out;
}
export function scanPixels(rgba, w, h, options = {}) {
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w > MAX_SIDE || h > MAX_SIDE || rgba.length !== w * h * 4)
        throw new Error('Invalid pixel dimensions');
    const opts = { ...DEFAULT_SCAN, ...options }, n = w * h, gray = new Uint8Array(n), hist = new Uint32Array(256);
    const markerMasks = { start: new Uint8Array(n), goal: new Uint8Array(n), coin: new Uint8Array(n) };
    for (let i = 0; i < n; i++) {
        const p = i * 4, a = rgba[p + 3] / 255, r = rgba[p] * a + 255 * (1 - a), g = rgba[p + 1] * a + 255 * (1 - a), b = rgba[p + 2] * a + 255 * (1 - a);
        const lum = Math.round(.299 * r + .587 * g + .114 * b);
        gray[i] = lum;
        hist[lum]++;
        // Strong marker colours, not faint notebook ruling or grey shadows.
        if (g > 65 && g - r > 24 && g - b > 20)
            markerMasks.start[i] = 1;
        else if (r > 110 && g > 85 && Math.min(r, g) - b > 40 && Math.abs(r - g) < 95 && g > r * .62)
            markerMasks.coin[i] = 1;
        else if (r > 80 && r - g > 35 && r - b > 27)
            markerMasks.goal[i] = 1;
    }
    const quantile = q => { let count = 0; for (let i = 0; i < 256; i++) {
        count += hist[i];
        if (count >= n * q)
            return i;
    } return 255; };
    const bright = quantile(.85), dark = quantile(.04), cleanDigital = bright > 205 && dark < 100;
    const ii = integralOf(gray, w, h), raw = new Uint8Array(n);
    const sensitivity = clamp(Number(opts.sensitivity) || 0, 0, 100), cleanup = clamp(Number(opts.cleanup) || 0, 0, 100);
    const ratio = .62 + sensitivity * .003, absolute = 8 + (100 - sensitivity) * .13;
    const r = Math.max(6, Math.round(Math.min(w, h) * .045));
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = y * w + x, v = gray[i], mean = localMean(ii, w, h, x, y, r);
            if (markerMasks.start[i] || markerMasks.goal[i] || markerMasks.coin[i])
                continue;
            if (opts.mode === 'objects')
                raw[i] = v < Math.max(28, bright * (.40 + sensitivity * .004)) ? 1 : 0;
            else
                raw[i] = (v < mean * ratio && mean - v > absolute || cleanDigital && v < Math.max(45, bright * .32)) ? 1 : 0;
        }
    // Preserve thick strokes while rejecting sub-pixel notebook ruling.
    let cleaned = raw.slice();
    if (cleanup > 20 && opts.mode !== 'objects') {
        cleaned = new Uint8Array(n);
        for (let y = 0; y < h - 1; y++)
            for (let x = 0; x < w - 1; x++) {
                const p = y * w + x;
                if (raw[p] && raw[p + 1] && raw[p + w] && raw[p + w + 1]) {
                    cleaned[p] = cleaned[p + 1] = cleaned[p + w] = cleaned[p + w + 1] = 1;
                }
            }
    }
    const repair = clamp(Math.round(Number(opts.repair) || 0), 0, 4);
    // Close gaps before filtering, to retain interrupted pen strokes.
    const closed = morphology(morphology(cleaned, w, h, repair, true), w, h, repair, false);
    for (let i = 0; i < n; i++)
        closed[i] |= cleaned[i];
    const filtered = new Uint8Array(n), edge = Math.max(3, Math.round(Math.min(w, h) * .055)), minArea = cleanup === 0 ? 1 : Math.max(3, Math.round(n * (.00005 + cleanup * .000012)));
    let removed = 0, kept = 0;
    for (const c of components(closed, w, h)) {
        const cw = c.right - c.left + 1, ch = c.bottom - c.top + 1;
        const marginNoise = cleanup > 35 && ((cw < w * .08 && ch > cw * 2 && (c.left < edge || c.right >= w - edge)) || (ch < h * .08 && cw > ch * 2 && (c.top < edge || c.bottom >= h - edge)));
        if (c.cells.length < minArea || marginNoise) {
            removed++;
            continue;
        }
        kept++;
        for (const p of c.cells)
            filtered[p] = 1;
    }
    const markers = { start: null, goal: null, coins: [] };
    for (const [kind, mask] of Object.entries(markerMasks)) {
        const groups = components(mask, w, h).filter(c => { const cw = c.right - c.left + 1, ch = c.bottom - c.top + 1; return c.cells.length >= Math.max(6, n * .00007) && cw / ch < 3 && ch / cw < 3 && cw < w * .25 && ch < h * .25; }).sort((a, b) => b.cells.length - a.cells.length);
        const positions = groups.slice(0, kind === 'coin' ? 12 : 1).map(({ x, y }) => ({ x, y }));
        if (kind === 'coin')
            markers.coins = positions;
        else
            markers[kind] = positions[0] || null;
    }
    let left = w, top = h, right = -1, bottom = -1;
    for (let i = 0; i < n; i++)
        if (filtered[i]) {
            const x = i % w, y = Math.floor(i / w);
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
        }
    for (const p of [markers.start, markers.goal, ...markers.coins].filter(Boolean)) {
        left = Math.min(left, p.x);
        right = Math.max(right, p.x);
        top = Math.min(top, p.y);
        bottom = Math.max(bottom, p.y);
    }
    if (!opts.crop || right < 0) {
        left = 0;
        top = 0;
        right = w - 1;
        bottom = h - 1;
    }
    else {
        const pad = Math.max(8, Math.round(Math.max(right - left, bottom - top) * .06));
        left = Math.max(0, left - pad);
        right = Math.min(w - 1, right + pad);
        top = Math.max(0, top - pad);
        bottom = Math.min(h - 1, bottom + pad);
    }
    const width = right - left + 1, height = bottom - top + 1, map = [];
    let wallCount = 0;
    for (let y = top; y <= bottom; y++)
        for (let x = left; x <= right; x++) {
            const p = filtered[y * w + x];
            map.push(p);
            wallCount += p;
        }
    const shift = p => p ? { x: p.x - left, y: p.y - top } : null;
    return { width, height, map, wallCount, totalPixels: map.length, markers: { start: shift(markers.start), goal: shift(markers.goal), coins: markers.coins.map(shift) }, diagnostics: { sourceWidth: w, sourceHeight: h, rawCount: raw.reduce((a, b) => a + b, 0), removed, kept, crop: { left, top, width, height }, lowContrast: bright - dark < 25 }, stages: { width: w, height: h, gray, raw, clean: filtered } };
}
