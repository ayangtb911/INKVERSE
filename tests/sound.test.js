import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSoundEngine } from '../client/src/sound.js';
function fixture(initial) {
    const data = new Map(initial ? [['inkverse:sound-enabled', initial]] : []);
    const oscillators = [], gains = [];
    const param = () => ({ value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
    const ctx = { state: 'running', currentTime: 1, destination: {}, createGain() { const node = { gain: param(), connect() {}, disconnect() {} }; gains.push(node); return node; }, createOscillator() { const node = { frequency: param(), connect() {}, disconnect() {}, start() {}, stop() {} }; oscillators.push(node); return node; }, resume() { this.state = 'running'; return Promise.resolve(); } };
    let creations = 0;
    const engine = createSoundEngine({ getContext: () => { creations++; return ctx; }, storage: () => ({ getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) }) });
    return { engine, ctx, oscillators, gains, data, count: () => creations };
}
test('audio is created lazily and only when unlocked', () => { const f = fixture(); assert.equal(f.engine.play('coin'), false); assert.equal(f.count(), 0); f.engine.unlock(); f.engine.unlock(); assert.equal(f.count(), 1); assert.equal(f.engine.play('coin'), true); assert.equal(f.oscillators.length, 2); });
test('mute silences master, blocks effects and persists choice', () => { const f = fixture(); f.engine.unlock(); f.engine.setEnabled(false); assert.equal(f.gains[0].gain.value, 0); assert.equal(f.engine.play('finish'), false); assert.equal(f.data.get('inkverse:sound-enabled'), 'off'); f.engine.setEnabled(true); assert.equal(f.gains[0].gain.value, .4); assert.equal(f.engine.play('finish'), true); });
test('stored muted preference prevents audio initialization', () => { const f = fixture('off'); f.engine.cue('start'); assert.equal(f.count(), 0); assert.equal(f.engine.isEnabled(), false); });
test('collision sound is rate limited', () => { const f = fixture(); f.engine.unlock(); assert.equal(f.engine.play('bump'), true); f.ctx.currentTime += .1; assert.equal(f.engine.play('bump'), false); f.ctx.currentTime += .3; assert.equal(f.engine.play('bump'), true); });
test('missing Web Audio and storage do not crash gameplay', () => { const e = createSoundEngine({ getContext: () => null, storage: () => { throw Error('unavailable'); } }); e.cue('scan'); assert.equal(e.play('ready'), false); assert.equal(e.setEnabled(false), false); });
test('a suspended context resumes before an interactive cue', async () => { const f = fixture(); f.ctx.state = 'suspended'; f.engine.cue('start'); await Promise.resolve(); assert.equal(f.oscillators.length, 2); });
