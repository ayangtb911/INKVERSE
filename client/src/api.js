export async function api(path, body) {
    const response = await fetch(`/api${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let data;
    try {
        data = await response.json();
    }
    catch {
        throw new Error('API unavailable. Start the server first.');
    }
    if (!response.ok)
        throw new Error(data.error || 'Request failed');
    return data;
}
export function portable(world, name) { const { width, height, map, start, goal, coins } = world; return { name, width, height, map, start, goal, coins }; }
