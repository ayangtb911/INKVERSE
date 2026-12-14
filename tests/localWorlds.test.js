import test from 'node:test';
import assert from 'node:assert/strict';
import { localList, saveLocal, STORAGE } from '../client/src/localWorlds.js';
function memoryStorage() {
    const store = new Map();
    return { getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v) };
}
const map = { name: 'Test', width: 7, height: 7, map: Array(49).fill(0), start: { x: 3, y: 3 }, goal: { x: 4, y: 4 }, coins: [] };
test('autosave survives a subsequent library read', () => {
    const storage = memoryStorage();
    const entry = saveLocal(map, storage);
    assert.deepEqual(localList(storage), [entry]);
});
test('replaying identical world does not duplicate it', () => {
    const storage = memoryStorage();
    const first = saveLocal(map, storage);
    const second = saveLocal(structuredClone(map), storage);
    assert.equal(first.id, second.id);
    assert.equal(localList(storage).length, 1);
});
test('edited map remains a separate saved version', () => {
    const storage = memoryStorage();
    saveLocal(map, storage);
    const edited = structuredClone(map);
    edited.map[0] = 1;
    saveLocal(edited, storage);
    assert.equal(localList(storage).length, 2);
    assert.equal(localList(storage)[0].map[0], 1);
});
test('storage failure is reported to caller', () => {
    const storage = memoryStorage();
    storage.setItem = () => { throw new Error('quota'); };
    assert.throws(() => saveLocal(map, storage), /quota/);
});
test('corrupted or absent local archive is handled', () => {
    const storage = memoryStorage();
    assert.deepEqual(localList(storage), []);
    storage.setItem(STORAGE, '{oops');
    assert.deepEqual(localList(storage), []);
    storage.setItem(STORAGE, '{}');
    assert.deepEqual(localList(storage), []);
});
