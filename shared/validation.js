import { MAX_SIDE } from './vision.js';
import { clearance, pointIndex } from './navigation.js';
export function validateWorld(input) {
    const fail = message => { throw new Error(message); };
    if (!input || typeof input !== 'object')
        fail('World is required');
    const { width, height, map } = input;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 7 || height < 7 || width > MAX_SIDE || height > MAX_SIDE)
        fail('Invalid map dimensions');
    if (!Array.isArray(map) || map.length !== width * height || map.some(p => p !== 0 && p !== 1))
        fail('Map must contain exactly width × height binary pixels');
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (!name || name.length > 80)
        fail('Name must be 1–80 characters');
    const world = { width, height, map }, free = clearance(world);
    const point = (p, label) => { if (!p || !Number.isInteger(p.x) || !Number.isInteger(p.y) || p.x < 0 || p.y < 0 || p.x >= width || p.y >= height || !free[pointIndex(world, p)])
        fail(`${label} must be on accessible floor`); return { x: p.x, y: p.y }; };
    if (!Array.isArray(input.coins) || input.coins.length > 12)
        fail('At most 12 checkpoints allowed');
    return { name, width, height, map, start: point(input.start, 'Start'), goal: point(input.goal, 'Goal'), coins: input.coins.map(p => point(p, 'Checkpoint')) };
}
