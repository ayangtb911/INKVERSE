// A local library shared by manual saves and the automatic save before play.
export const STORAGE = 'inkverse-worlds-v1';
const LIMIT = 12;

export function localList(storage) {
    try {
        storage ??= globalThis.localStorage;
        const list = JSON.parse(storage.getItem(STORAGE) || '[]');
        return Array.isArray(list) ? list.filter(item => item && typeof item === 'object' && item.id) : [];
    } catch {
        return [];
    }
}

function signature({ name, width, height, map, start, goal, coins }) {
    return JSON.stringify([name, width, height, map, start, goal, coins]);
}

export function saveLocal(world, storage = globalThis.localStorage) {
    const list = localList(storage);
    const key = signature(world);
    const previous = list.find(item => signature(item) === key);
    const entry = {
        ...world,
        id: previous?.id || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        createdAt: previous?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
    };
    // Replaying the exact same map updates its position in the library, not the number of entries.
    // A changed map is a separate version. Storage failures propagate so the UI cannot claim it saved.
    storage.setItem(STORAGE, JSON.stringify([entry, ...list.filter(item => item.id !== entry.id)].slice(0, LIMIT)));
    return entry;
}
