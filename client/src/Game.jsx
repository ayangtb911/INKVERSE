import { useEffect, useRef, useState, useMemo } from 'react';
import { clearance, findPath, nearestFree, movePlayer } from '../../shared/navigation.js';
import { paintMap, mark } from './MapCanvas.jsx';
import { sound } from './sound.js';
const directions = { w: [0, -1], arrowup: [0, -1], s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0], d: [1, 0], arrowright: [1, 0] };
const initialStats = { seconds: 0, distance: 0, collected: 0, collisions: 0, complete: false, autoUsed: false, nodes: 0, routeLength: 0 };
function Joystick({ input }) {
    const ref = useRef(null), pointer = useRef(null), [position, setPosition] = useState({ x: 0, y: 0 });
    function move(e) { const r = ref.current.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height / 2, range = r.width * .32, m = Math.hypot(dx, dy), factor = Math.min(1, m / range), x = m ? dx / m * factor : 0, y = m ? dy / m * factor : 0; input.current = { x, y }; setPosition({ x: x * range, y: y * range }); }
    function release(e) { if (pointer.current !== e.pointerId)
        return; pointer.current = null; input.current = { x: 0, y: 0 }; setPosition({ x: 0, y: 0 }); }
    return <div className="joystick" ref={ref} aria-label="Drag joystick to move" onPointerDown={e => { if (pointer.current !== null)
        return; e.preventDefault(); sound.unlock(); pointer.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={e => { if (pointer.current === e.pointerId)
        move(e); }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}><span className="joy-n">↑</span><span className="joy-s">↓</span><span className="joy-w">←</span><span className="joy-e">→</span><div className="joy-thumb" style={{ transform: `translate(${position.x}px,${position.y}px)` }}/></div>;
}
export default function Game({ world, worldName, saveStatus, onExit, soundEnabled, onToggleSound }) {
    const canvasRef = useRef(null), joystick = useRef({ x: 0, y: 0 }), control = useRef(null), [stats, setStats] = useState(initialStats), [auto, setAuto] = useState(false), [showRoute, setShowRoute] = useState(false), [notice, setNotice] = useState('Reach the coral beacon. Collect gold checkpoints along the way.'), [resetKey, setResetKey] = useState(0);
    const free = useMemo(() => clearance(world), [world]);
    useEffect(() => {
        const canvas = canvasRef.current, scale = Math.max(2, Math.floor(850 / Math.max(world.width, world.height))), w = world.width, h = world.height;
        canvas.width = w * scale;
        canvas.height = h * scale;
        const ctx = canvas.getContext('2d'), base = document.createElement('canvas');
        base.width = w;
        base.height = h;
        paintMap(base.getContext('2d'), w, h, world.map);
        const routeLayer = document.createElement('canvas');
        routeLayer.width = w * scale;
        routeLayer.height = h * scale;
        const routeCtx = routeLayer.getContext('2d');
        routeCtx.setTransform(scale, 0, 0, scale, 0, 0);
        window.scrollTo(0, 0);
        const keys = new Set();
        let p = { ...world.start }, frame, last = performance.now(), began = null, lastPublish = 0, travel = 0, collisions = 0, wasBlocked = false, won = false, autoUsed = false, route = null, waypoint = 0, automatic = false, visible = false;
        const collected = new Set();
        joystick.current = { x: 0, y: 0 };
        const speed = Math.max(36, Math.min(105, Math.max(w, h) * .36));
        function publish(now) { setStats({ seconds: began === null ? 0 : Math.floor((now - began) / 1000), distance: Math.round(travel), collected: collected.size, collisions, complete: won, autoUsed, nodes: route?.visited.length || 0, routeLength: Math.round(route?.distance || 0) }); }
        function stopAuto() { if (automatic) {
            automatic = false;
            setAuto(false);
        } }
        function plan() { const start = nearestFree(world, free, p); route = findPath(world, start, world.goal, free); waypoint = 0; routeCtx.clearRect(0, 0, w, h); routeCtx.fillStyle = 'rgba(110,184,239,.16)'; for (const i of route.visited)
            routeCtx.fillRect(i % w, Math.floor(i / w), 1, 1); if (route.path.length) {
            routeCtx.strokeStyle = '#f3cb75';
            routeCtx.lineWidth = 1.15;
            routeCtx.setLineDash([2, 2]);
            routeCtx.beginPath();
            route.path.forEach((q, i) => i ? routeCtx.lineTo(q.x + .5, q.y + .5) : routeCtx.moveTo(q.x + .5, q.y + .5));
            routeCtx.stroke();
            routeCtx.setLineDash([]);
        } publish(performance.now()); return route.path.length > 0; }
        function toggleAuto() { if (won)
            return; if (automatic) {
            stopAuto();
            sound.cue('off');
            return;
        } if (!plan()) {
            sound.cue('error');
            setNotice('No route to the finish. Return to the editor and repair the map.');
            return;
        } sound.cue('auto'); automatic = true; autoUsed = true; visible = true; setShowRoute(true); setAuto(true); setNotice('Autopilot is following a real A* route. Move manually to take over.'); }
        control.current = { toggleAuto, toggleRoute() { visible = !visible; if (visible && !automatic)
                plan(); setShowRoute(visible); }, stopAuto };
        function down(e) { const k = e.key.toLowerCase(); if (!directions[k] || e.ctrlKey || e.metaKey || e.altKey)
            return; e.preventDefault(); sound.unlock(); keys.add(k); stopAuto(); }
        function up(e) { keys.delete(e.key.toLowerCase()); }
        function clear() { keys.clear(); joystick.current = { x: 0, y: 0 }; stopAuto(); }
        function visibility() { if (document.hidden)
            clear(); }
        window.addEventListener('keydown', down);
        window.addEventListener('keyup', up);
        window.addEventListener('blur', clear);
        document.addEventListener('visibilitychange', visibility);
        function draw() {
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(base, 0, 0);
            if (visible && route)
                ctx.drawImage(routeLayer, 0, 0, w, h);
            mark(ctx, world.start, '#7ce6a1', 3);
            mark(ctx, world.goal, '#ff846d', 4);
            world.coins.forEach((q, i) => { if (!collected.has(i))
                mark(ctx, q, '#f6d365', 2.1); });
            ctx.save();
            ctx.translate(p.x + .5, p.y + .5);
            ctx.fillStyle = 'rgba(251,218,137,.14)';
            ctx.beginPath();
            ctx.arc(0, 0, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#0d1514';
            ctx.beginPath();
            ctx.arc(.6, 1.1, 3.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#f7d17a';
            ctx.beginPath();
            ctx.arc(0, 0, 2.7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff4d0';
            ctx.fillRect(-1.2, -1.5, 1.1, 1.1);
            ctx.restore();
        }
        function loop(now) {
            const dt = Math.max(0, Math.min(.05, (now - last) / 1000));
            last = now;
            if (!won) {
                let dx = joystick.current.x, dy = joystick.current.y;
                for (const k of keys) {
                    dx += directions[k][0];
                    dy += directions[k][1];
                }
                let magnitude = Math.hypot(dx, dy);
                if (magnitude > .06) {
                    stopAuto();
                    if (magnitude > 1) {
                        dx /= magnitude;
                        dy /= magnitude;
                    }
                    dx *= speed * dt;
                    dy *= speed * dt;
                }
                else if (automatic && route) {
                    let budget = speed * dt;
                    const old = { ...p };
                    while (budget > .00001 && waypoint < route.path.length) {
                        const target = route.path[waypoint], x = target.x - p.x, y = target.y - p.y, d = Math.hypot(x, y);
                        if (d < .0001) {
                            waypoint++;
                            continue;
                        }
                        const amount = Math.min(budget, d), next = movePlayer(world, free, p, x / d * amount, y / d * amount);
                        p = { x: next.x, y: next.y };
                        budget -= amount;
                        if (Math.hypot(p.x - target.x, p.y - target.y) < .001) {
                            p = { ...target };
                            waypoint++;
                        }
                        else if (next.blocked) {
                            stopAuto();
                            setNotice('Autopilot stopped at an obstacle. Try again or edit the map.');
                            break;
                        }
                    }
                    const moved = Math.hypot(p.x - old.x, p.y - old.y);
                    travel += moved;
                    if (moved && began === null)
                        began = now;
                    if (waypoint >= route.path.length)
                        stopAuto();
                    dx = dy = 0;
                }
                else
                    dx = dy = 0;
                if (dx || dy) {
                    const next = movePlayer(world, free, p, dx, dy), moved = Math.hypot(next.x - p.x, next.y - p.y);
                    p = { x: next.x, y: next.y };
                    travel += moved;
                    if (moved && began === null)
                        began = now;
                    if (next.blocked && !wasBlocked) {
                        collisions++;
                        sound.play('bump');
                    }
                    wasBlocked = next.blocked;
                }
                else
                    wasBlocked = false;
                world.coins.forEach((q, i) => { if (!collected.has(i) && Math.hypot(q.x - p.x, q.y - p.y) < 5) {
                    collected.add(i); sound.play('coin');
                } });
                if (Math.hypot(world.goal.x - p.x, world.goal.y - p.y) < 3.5) {
                    won = true;
                    sound.play('finish');
                    stopAuto();
                    setNotice('World completed! Your achievements are shown below.');
                    publish(now);
                }
                if (now - lastPublish > 200 && !won) {
                    lastPublish = now;
                    publish(now);
                }
            }
            draw();
            if (!won) frame = requestAnimationFrame(loop);
        }
        draw();
        frame = requestAnimationFrame(loop);
        return () => { cancelAnimationFrame(frame); window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear); document.removeEventListener('visibilitychange', visibility); control.current = null; };
    }, [world, free, resetKey]);
    function restart() { sound.cue('start'); setAuto(false); setShowRoute(false); setStats(initialStats); setNotice('New run. Reach the coral beacon.'); setResetKey(k => k + 1); }
    // Keep completion separate from the canvas: on small screens a canvas-sized overlay
    // can clip replay controls. The next run remounts the canvas and restarts the loop.
    if (stats.complete) return (
        <main className="results-shell">
            <header className="game-header">
                <button className="quiet" onClick={onExit}>← Editor</button>
                <div className="brand-small">INK<span>VERSE</span></div><button className="quiet sound-toggle" type="button" aria-pressed={soundEnabled} onClick={onToggleSound} aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"}>{soundEnabled ? "♫ On" : "♫ Off"}</button>
            </header>
            <section className="results-panel">
                <div className="eyebrow">RUN COMPLETE</div>
                <h1>World conquered.</h1>
                <p className="results-world">{worldName || 'Untitled world'}</p>
                <div className="results-stats">
                    <div><small>TIME</small><strong>{Math.floor(stats.seconds / 60)}:{String(stats.seconds % 60).padStart(2, '0')}</strong></div>
                    <div><small>CHECKPOINTS</small><strong>{stats.collected}/{world.coins.length}</strong></div>
                    <div><small>DISTANCE</small><strong>{stats.distance} px</strong></div>
                    <div><small>COLLISIONS</small><strong>{stats.collisions}</strong></div>
                </div>
                <h2>Achievements</h2>
                <div className="achievement-list">
                    <span>✓ Explorer</span>
                    {!stats.autoUsed && <span>✓ Manual navigator</span>}
                    {world.coins.length > 0 && stats.collected === world.coins.length && <span>✓ Collector</span>}
                    {stats.collisions === 0 && <span>✓ Clean run</span>}
                    {stats.autoUsed && <span>✓ AI co-pilot</span>}
                </div>
                <p className="results-save" role="status">{saveStatus}</p>
                <div className="results-actions">
                    <button className="primary wide" onClick={restart}>↻ Play again</button>
                    <button className="secondary wide" onClick={onExit}>← Return to editor</button>
                </div>
            </section>
        </main>
    );
    return <main className="game-shell"><header className="game-header"><button className="quiet" onClick={onExit}>← Editor</button><div className="brand-small">INK<span>VERSE</span></div><button className="quiet sound-toggle" type="button" aria-pressed={soundEnabled} onClick={onToggleSound} aria-label={soundEnabled ? "Mute sound effects" : "Enable sound effects"}>{soundEnabled ? "♫ On" : "♫ Off"}</button><button className="quiet" onClick={restart}>↻ Reset</button></header><div className="game-status"><span className="status-dot"/>{stats.complete ? 'WORLD COMPLETE' : 'EXPLORATION ACTIVE'}<span className="game-time">{Math.floor(stats.seconds / 60)}:{String(stats.seconds % 60).padStart(2, '0')}</span></div><div className="game-board"><canvas ref={canvasRef} aria-label="Playable scanned map" style={{ aspectRatio: `${world.width}/${world.height}` }}/></div><div className="game-metrics"><div><small>CHECKPOINTS</small><strong>{stats.collected}/{world.coins.length}</strong></div><div><small>TRAVEL</small><strong>{stats.distance}<em> px</em></strong></div><div><small>A* EXPLORED</small><strong>{stats.nodes.toLocaleString()}</strong></div></div><div className="game-controls"><Joystick input={joystick}/><div className="game-actions"><button className={auto ? 'primary' : 'secondary'} onClick={() => control.current?.toggleAuto()} disabled={stats.complete}>{auto ? 'Ⅱ Stop autopilot' : '▷ Autopilot'}</button><button className="quiet" onClick={() => control.current?.toggleRoute()}>{showRoute ? 'Hide route' : 'Show A* route'}</button><small>WASD / arrows on desktop</small></div></div><p className="game-notice" role="status">{notice}</p></main>;
}
