import { useState, useEffect, useMemo, useRef } from 'react';
import { DEFAULT_SCAN } from '../../shared/vision.js';
import { prepareWorld, clearance, nearestFree, findPath } from '../../shared/navigation.js';
import { validateWorld } from '../../shared/validation.js';
import { decodeImage, scan } from './image.js';
import { api, portable } from './api.js';
import MapCanvas from './MapCanvas.jsx';
import Game from './Game.jsx';
import { sound } from './sound.js';
import { STORAGE, localList, saveLocal } from './localWorlds.js';
const sampleUrl = '/samples/marker-maze.png';
function download(world) { const url = URL.createObjectURL(new Blob([JSON.stringify(world)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'inkverse-world.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function App() {
    const [source, setSource] = useState(null);
    const [soundEnabled, setSoundEnabled] = useState(sound.isEnabled);
    function toggleSound() { const enabled = sound.setEnabled(!soundEnabled); setSoundEnabled(enabled); if (enabled) sound.cue('ready'); }
    const [options, setOptions] = useState(DEFAULT_SCAN);
    const [result, setResult] = useState(null);
    const [world, setWorld] = useState(null);
    const [name, setName] = useState('Untitled world');
    const [stage, setStage] = useState('world');
    const [mode, setMode] = useState('wall');
    const [editing, setEditing] = useState(false);
    const [brush, setBrush] = useState(3);
    const [error, setError] = useState('');
    const [status, setStatus] = useState('');
    const [busy, setBusy] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [playSave, setPlaySave] = useState('');
    const [library, setLibrary] = useState(false);
    const [cloud, setCloud] = useState([]);
    const [locals, setLocals] = useState(localList);
    const [database, setDatabase] = useState('checking');
    const [routeVisible, setRouteVisible] = useState(false);
    const [serverReport, setServerReport] = useState(null);
    const [undo, setUndo] = useState([]);
    const [dragging, setDragging] = useState(false);
    const request = useRef(0), editorRef = useRef(null);
    useEffect(() => { api('/health').then(r => setDatabase(r.database)).catch(() => setDatabase('offline')); }, []);
    const route = useMemo(() => world?.start && world?.goal ? findPath(world, world.start, world.goal) : null, [world]);
    const diagnostics = result?.diagnostics;
    const wallCount = world?.map.reduce((a, b) => a + b, 0) || 0;
    async function load(file) {
        if (!file)
            return;
        const id = ++request.current;
        setBusy(true);
        setError('');
        setStatus('Decoding image…');
        setWorld(null);
        setEditing(false);
        setResult(null);
        setSource(null);
        setUndo([]);
        setServerReport(null);
        setRouteVisible(false);
        try {
            const decoded = await decodeImage(file);
            if (id !== request.current)
                return;
            setSource(decoded);
            setName(file.name.replace(/\.[^.]+$/, '').slice(0, 80) || 'Untitled world');
            setStatus('Image ready. Generate a world to analyze it.');
        }
        catch (e) {
            if (id === request.current) {
                setError(e.message);
                setStatus('');
                sound.play('error');
            }
        }
        finally {
            if (id === request.current)
                setBusy(false);
        }
    }
    async function sample() { try {
        const response = await fetch(sampleUrl);
        if (!response.ok)
            throw Error('Sample missing');
        await load(new File([await response.blob()], 'Marker maze.png', { type: 'image/png' }));
    }
    catch (e) {
        setError(e.message);
    } }
    async function generate() {
        if (!source || busy)
            return;
        sound.cue('scan');
        const id = ++request.current;
        setBusy(true);
        setEditing(false);
        setError('');
        setStatus('Analyzing ink, shapes and markers…');
        setServerReport(null);
        setRouteVisible(false);
        // Yield a frame so the progress status can be rendered before real computation.
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        try {
            const start = performance.now(), scanResult = scan(source, options), prepared = prepareWorld(scanResult);
            if (id !== request.current)
                return;
            setResult({ ...scanResult, elapsed: Math.round(performance.now() - start) });
            setWorld(prepared);
            setEditing(false);
            setStage('world');
            setUndo([]);
            setStatus('Scan complete. Review the map or enter your world.');
            sound.play(prepared.start && prepared.goal && scanResult.wallCount ? 'ready' : 'error');
            requestAnimationFrame(() => editorRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
            if (!scanResult.wallCount)
                setError('No walls found. Increase sensitivity, switch mode or draw walls in the editor.');
            if (!prepared.start || !prepared.goal)
                setError('No safe floor detected. Lower sensitivity or erase some walls.');
        }
        catch (e) {
            if (id === request.current) {
                setError(e.message);
                setStatus('');
                sound.play('error');
            }
        }
        finally {
            if (id === request.current)
                setBusy(false);
        }
    }
    function reset() { setEditing(false); request.current++; setSource(null); setResult(null); setWorld(null); setError(''); setStatus(''); setBusy(false); setServerReport(null); setUndo([]); setRouteVisible(false); }
    function paint(p, previous) {
        if (!world || !editing || stage !== 'world')
            return;
        setServerReport(null);
        setRouteVisible(false);
        if (p === previous) {
            setUndo(old => [...old.slice(-9), world]);
        }
        if (mode === 'start' || mode === 'goal' || mode === 'coin') {
            const free = clearance(world), target = nearestFree(world, free, p);
            if (!target)
                return;
            setWorld(old => mode === 'coin' ? { ...old, coins: old.coins.length >= 12 ? old.coins : [...old.coins, target] } : { ...old, [mode]: target });
            return;
        }
        setWorld(old => {
            const map = old.map.slice(), steps = Math.max(1, Math.ceil(Math.hypot(p.x - previous.x, p.y - previous.y)));
            for (let i = 0; i <= steps; i++) {
                const x = Math.round(previous.x + (p.x - previous.x) * i / steps), y = Math.round(previous.y + (p.y - previous.y) * i / steps);
                for (let dy = -brush; dy <= brush; dy++)
                    for (let dx = -brush; dx <= brush; dx++) {
                        const a = x + dx, b = y + dy;
                        if (dx * dx + dy * dy <= brush * brush && a >= 0 && b >= 0 && a < old.width && b < old.height)
                            map[b * old.width + a] = mode === 'wall' ? 1 : 0;
                    }
            }
            const next = { ...old, map }, free = clearance(next);
            next.start = old.start ? nearestFree(next, free, old.start) : nearestFree(next, free, p);
            next.goal = old.goal ? nearestFree(next, free, old.goal) : nearestFree(next, free, { x: next.width - 5, y: next.height - 5 });
            next.coins = old.coins.map(q => nearestFree(next, free, q)).filter(Boolean);
            return next;
        });
    }
    function undoEdit() { if (!editing || !undo.length)
        return; setWorld(undo[undo.length - 1]); setUndo(old => old.slice(0, -1)); setServerReport(null); }
    async function save(kind) { setError(''); try {
        const payload = validateWorld(portable(world, name));
        if (kind === 'cloud') {
            await api('/worlds', payload);
            setStatus('Saved to MongoDB world library.');
        }
        else {
            saveLocal(payload);
            setLocals(localList());
            setStatus('Saved on this device.');
        }
    }
    catch (e) {
        setError(e.message);
    } }
    function enterWorld() {
        if (!world?.start || !world?.goal) return;
        setError('');
        let payload;
        try {
            payload = validateWorld(portable(world, name.trim() || 'Untitled world'));
        } catch (e) {
            setError(e.message);
            return;
        }
        try {
            saveLocal(payload);
            setLocals(localList());
            setPlaySave('World saved on this device. Find it in Library.');
            setStatus('World saved locally. You can play it again from Library.');
        } catch {
            setPlaySave('Local save failed. You can still play; export JSON from the editor before closing.');
            setStatus('Local save failed. Export JSON to keep this world.');
        }
        sound.cue('start');
        setEditing(false);
        setPlaying(true);
    }
    function exitGame() {
        setEditing(false);
        setPlaying(false);
        setLibrary(false);
        requestAnimationFrame(() => editorRef.current?.scrollIntoView({ block: 'start' }));
    }
    async function openLibrary() { setEditing(false); setLibrary(true); setError(''); setLocals(localList()); try {
        setCloud(await api('/worlds'));
        setDatabase('connected');
    }
    catch {
        setCloud([]);
        setDatabase('offline');
    } }
    async function loadWorld(entry, remote) { try {
        const data = remote ? await api(`/worlds/${entry._id}`) : entry;
        const validated = validateWorld(data);
        request.current++;
        setBusy(false);
        setName(validated.name);
        setWorld(validated);
        setEditing(false);
        setSource(null);
        setResult(null);
        setStage('world');
        setUndo([]);
        setRouteVisible(false);
        setServerReport(null);
        setLibrary(false);
        setError('');
        setStatus('Saved world loaded.');
        requestAnimationFrame(() => editorRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    }
    catch (e) {
        setError(e.message);
    } }
    async function importWorld(file) { if (!file)
        return; try {
        if (file.size > 600000)
            throw Error('World file is too large.');
        await loadWorld(JSON.parse(await file.text()), false);
    }
    catch (e) {
        setError(e.message);
    } }
    async function verify() { setError(''); try {
        const payload = validateWorld(portable(world, name)), r = await api('/route', payload);
        setServerReport(r);
        setStatus('Backend independently calculated the route.');
    }
    catch (e) {
        setError(e.message);
    } }
    const stageData = result && stage !== 'world' ? { width: result.stages.width, height: result.stages.height, ...(stage === 'gray' ? { gray: result.stages.gray } : { map: stage === 'raw' ? result.stages.raw : result.stages.clean }) } : null;
    if (playing && world?.start && world?.goal)
        return <Game world={world} worldName={name} saveStatus={playSave} onExit={exitGame} soundEnabled={soundEnabled} onToggleSound={toggleSound}/>;
    return <main className="app"><header className="topbar"><a href="#" className="brand" onClick={e => { e.preventDefault(); setLibrary(false); }}><span className="brand-icon">▧</span> INK<span>VERSE</span></a><div className="header-actions"><span className="db-status"><i className={database === 'connected' ? 'online' : ''}/>{database === 'connected' ? 'MongoDB online' : 'Local mode'}</span><button className="quiet sound-toggle" type="button" aria-pressed={soundEnabled} onClick={toggleSound} aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"}>{soundEnabled ? "♫ SFX on" : "♫ SFX off"}</button><button className="quiet" onClick={openLibrary}>Library</button></div></header>
 <section className="hero"><div className="eyebrow"><span className="status-dot"/> PHYSICAL → DIGITAL → PLAYABLE</div><h1>Paper becomes<br /> <em>a world.</em></h1><p>Capture a drawing. Watch the vision engine discover its geometry. Enter a world generated from your own marks.</p><div className="hero-steps"><span><b>01</b> Capture</span><span><b>02</b> Analyze</span><span><b>03</b> Explore</span></div></section>
 {error && <div className="alert" role="alert">{error}</div>}{status && <p className="status-message" role="status">{status}</p>}
 {library ? <section className="panel library"><div className="section-head"><div><div className="eyebrow">Your archive</div><h2>World library</h2></div><button className="quiet" onClick={() => setLibrary(false)}>← Back</button></div><h3>On this device</h3>{!locals.length && <p className="muted">No local worlds saved yet.</p>}{locals.map(entry => <div className="library-row" key={entry.id}><button className="quiet" onClick={() => loadWorld(entry, false)}>{entry.name} · {entry.width}×{entry.height}</button><button className="quiet" onClick={() => { try {
            const list = localList().filter(x => x.id !== entry.id);
            localStorage.setItem(STORAGE, JSON.stringify(list));
            setLocals(list);
        }
        catch (e) {
            setError(e.message);
        } }}>Remove</button></div>)}<h3>MongoDB library</h3><p className="muted">{database === 'connected' ? 'Public demo worlds (do not save sensitive maps).' : 'Database unavailable. Local worlds still work.'}</p>{cloud.map(entry => <div className="library-row" key={entry._id}><button className="quiet" onClick={() => loadWorld(entry, true)}>{entry.name} · {entry.width}×{entry.height}</button></div>)}</section> : <>
 <div className="studio-grid"><section className="panel capture-panel"><div className="section-head"><div><div className="eyebrow">01 / INPUT</div><h2>Capture a map</h2></div>{source && <button className="quiet" onClick={reset}>Clear</button>}</div>
 <div className={`dropzone ${dragging ? 'dragging' : ''}`} onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); load(e.dataTransfer.files?.[0]); }}>{source ? <img src={source.url} alt="Uploaded drawing"/> : <div><div className="scan-icon">⌑</div><strong>Drop your drawing here</strong><p>JPG, PNG, WebP · up to 15 MB</p></div>}</div>
 <div className="capture-buttons"><label className="secondary file-button">↑ Upload<input type="file" accept="image/*" onChange={e => { load(e.target.files?.[0]); e.target.value = ''; }}/></label><label className="secondary file-button">◎ Camera<input type="file" accept="image/*" capture="environment" onChange={e => { load(e.target.files?.[0]); e.target.value = ''; }}/></label></div><div className="inline-links"><button className="quiet" onClick={sample}>Try a sample map</button><label className="quiet file-button">Import JSON<input type="file" accept=".json,application/json" onChange={e => { importWorld(e.target.files?.[0]); e.target.value = ''; }}/></label></div>
 {locals.length > 0 && <button className="secondary wide resume-world" onClick={() => loadWorld(locals[0], false)}>Resume last saved world →</button>}
 <div className="legend"><span><i className="legend-wall"/> Black: walls</span><span><i className="legend-start"/> Green: start</span><span><i className="legend-goal"/> Red: finish</span><span><i className="legend-coin"/> Yellow: checkpoints</span></div></section>
 <section className="panel settings-panel"><div className="eyebrow">02 / VISION LAB</div><h2>Recognition controls</h2><label className="field">Scan mode<select value={options.mode} onChange={e => setOptions(o => ({ ...o, mode: e.target.value }))}><option value="drawing">Ink / drawing (adaptive)</option><option value="objects">Dark objects on light surface</option></select></label>{[['sensitivity', 'Ink sensitivity', 100, 'Higher detects fainter marks; may also detect shadows.'], ['cleanup', 'Noise cleanup', 100, 'Higher removes small specks and thin ruling; may remove tiny obstacles.'], ['repair', 'Gap repair', 4, 'Higher bridges small breaks in walls; may close narrow entrances.']].map(([key, label, max, help]) => <label className="field slider-field" key={key}><span>{label}<b>{options[key]}{key === 'repair' ? ' px' : '%'}</b></span><input type="range" min="0" max={max} value={options[key]} onChange={e => setOptions(o => ({ ...o, [key]: Number(e.target.value) }))}/><small className="slider-help">{help}</small></label>)}<label className="check"><input type="checkbox" checked={options.crop} onChange={e => setOptions(o => ({ ...o, crop: e.target.checked }))}/> Crop empty margins automatically</label><button className="primary wide" onClick={generate} disabled={!source || busy}>{busy ? 'Processing…' : world ? 'Rescan drawing' : 'Generate world →'}</button><p className="muted tiny">Local computer vision, not a remote multimodal AI. Adjust the sliders for difficult photographs.</p></section></div>
 {world && <section className="panel editor" ref={editorRef}><div className="section-head"><div><div className="eyebrow">03 / WORLD STUDIO</div><h2>Inspect & enter</h2></div><button className="primary" disabled={!world.start || !world.goal} onClick={enterWorld}>Play world →</button></div><div className="stat-grid"><div><small>MAP SIZE</small><strong>{world.width}×{world.height}</strong></div><div><small>WALL PIXELS</small><strong>{wallCount.toLocaleString()}</strong></div><div><small>ROUTE</small><strong>{route?.path.length ? `${Math.round(route.distance)} px` : 'Unavailable'}</strong></div><div><small>SCAN TIME</small><strong>{result ? `${result.elapsed} ms` : 'Saved'}</strong></div></div>{result && <div className="tabs">{[['world', 'Game map'], ['gray', 'Grayscale'], ['raw', 'Detected ink'], ['clean', 'Cleaned mask']].map(([key, label]) => <button className={stage === key ? 'selected' : 'quiet'} key={key} onClick={() => { setStage(key); if (key !== 'world') setEditing(false); }}>{label}</button>)}</div>}
 <div className="edit-mode-bar"><div><strong>{editing ? 'Editing enabled' : 'Map locked'}</strong><p className="muted tiny">{editing ? 'Choose a tool and touch the map to edit. Tap Done when finished.' : 'Scroll freely over the map. Editing is off.'}</p></div><button type="button" aria-pressed={editing} className={editing ? 'primary' : 'secondary'} onClick={() => { if (!editing) setStage('world'); setEditing(v => !v); }}>{editing ? '✓ Done editing' : '✎ Edit world'}</button></div>
 <div className="editor-grid"><div className="map-frame"><MapCanvas key={editing && stage === 'world' ? 'edit' : 'view'} world={world} stage={stageData} route={routeVisible ? route : null} onPaint={editing && stage === 'world' ? (mode === 'start' || mode === 'goal' || mode === 'coin' ? ((p, prev) => { if (p === prev)
                paint(p, prev); }) : paint) : undefined}/><div className="map-caption">{stage === 'world' ? (editing ? 'Tap or drag to edit the collision map.' : 'Read-only preview · scroll freely.') : 'Actual intermediate output from the scan.'}</div></div><div className="editor-tools"><h3>Map correction</h3>{editing ? <><div className="tools">{[['wall', 'Draw wall'], ['erase', 'Erase'], ['start', 'Set start'], ['goal', 'Set finish'], ['coin', 'Add checkpoint']].map(([k, label]) => <button key={k} className={mode === k ? 'selected' : 'quiet'} onClick={() => { setMode(k); setStage('world'); }}>{label}</button>)}</div><label className="field slider-field"><span>Brush radius <b>{brush}px</b></span><input type="range" min="1" max="12" value={brush} onChange={e => setBrush(Number(e.target.value))}/></label><div className="capture-buttons"><button className="quiet" disabled={!undo.length} onClick={undoEdit}>↶ Undo</button><button className="quiet" onClick={() => { if (!editing) return; setUndo(old => [...old.slice(-9), world]); setWorld(o => ({ ...o, coins: [] })); setServerReport(null); }}>Clear checkpoints</button></div></> : <p className="muted tiny">Tap Edit world above to draw, erase or move markers.</p>}<button className="secondary wide" onClick={() => { setStage('world'); setRouteVisible(v => !v); }}>{routeVisible ? 'Hide route' : 'Preview A* route'}</button><p className="muted tiny">{route?.path.length ? `${route.visited.length.toLocaleString()} nodes explored. A* respects character clearance.` : 'No route found: erase blocked passages or move the endpoints.'}</p>{diagnostics && <p className="muted tiny">Raw ink: {diagnostics.rawCount.toLocaleString()} px · {diagnostics.removed} noise regions removed · {diagnostics.kept} retained.{diagnostics.lowContrast ? ' Low contrast detected; adjust sensitivity.' : ''}</p>}</div></div>
 <div className="save-bar"><label className="field">World name<input maxLength="80" value={name} onChange={e => setName(e.target.value)}/></label><div className="save-buttons"><button className="secondary" onClick={() => save('local')}>Save local</button><button className="secondary" onClick={() => save('cloud')}>Save MongoDB</button><button className="quiet" onClick={() => { try {
                download(validateWorld(portable(world, name)));
            }
            catch (e) {
                setError(e.message);
            } }}>Export JSON</button><button className="quiet" onClick={verify}>Verify with API</button></div>{serverReport && <p className="status-message">Server: {serverReport.reachable ? 'route found' : 'unreachable'} · {serverReport.nodesExplored} nodes · {Math.round(serverReport.distance)} px</p>}</div></section>}
 </>}
 <footer><span>INKVERSE / COMPUTER VISION PLAYGROUND</span><span>React · Express · Node · MongoDB</span></footer></main>;
}
export default App;
