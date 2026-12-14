import { useEffect, useRef } from 'react';
export function paintMap(ctx, w, h, map) {
    const image = ctx.createImageData(w, h);
    for (let i = 0; i < map.length; i++) {
        const p = i * 4, wall = map[i];
        const c = wall ? [94, 234, 188] : [23, 36, 33];
        image.data[p] = c[0];
        image.data[p + 1] = c[1];
        image.data[p + 2] = c[2];
        image.data[p + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
}
export function mark(ctx, p, color, r = 3.4) { if (!p)
    return; ctx.beginPath(); ctx.arc(p.x + .5, p.y + .5, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = '#101716'; ctx.lineWidth = 1; ctx.stroke(); }
export default function MapCanvas({ world, stage, onPaint, route }) {
    const ref = useRef(null), held = useRef(null), previous = useRef(null);
    useEffect(() => {
        if (!world && !stage)
            return;
        const c = ref.current, ctx = c.getContext('2d');
        const w = stage?.width || world.width, h = stage?.height || world.height;
        c.width = w;
        c.height = h;
        if (stage?.gray) {
            const img = ctx.createImageData(w, h);
            for (let i = 0; i < stage.gray.length; i++) {
                const p = i * 4;
                img.data[p] = img.data[p + 1] = img.data[p + 2] = stage.gray[i];
                img.data[p + 3] = 255;
            }
            ctx.putImageData(img, 0, 0);
        }
        else
            paintMap(ctx, w, h, stage?.map || world.map);
        if (!stage) {
            if (route?.path.length) {
                ctx.strokeStyle = '#f4d18d';
                ctx.lineWidth = 1.4;
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                route.path.forEach((p, i) => i ? ctx.lineTo(p.x + .5, p.y + .5) : ctx.moveTo(p.x + .5, p.y + .5));
                ctx.stroke();
                ctx.setLineDash([]);
            }
            mark(ctx, world.start, '#72f2a7');
            mark(ctx, world.goal, '#ff846d');
            world.coins?.forEach(p => mark(ctx, p, '#f6d365', 2));
        }
    }, [world, stage, route]);
    function point(e) { const c = ref.current, r = c.getBoundingClientRect(); return { x: Math.max(0, Math.min(c.width - 1, Math.floor((e.clientX - r.left) / r.width * c.width))), y: Math.max(0, Math.min(c.height - 1, Math.floor((e.clientY - r.top) / r.height * c.height))) }; }
    function release(e) { if (held.current === e.pointerId) { held.current = null; previous.current = null; } }
    return <canvas className={`map-canvas ${onPaint ? 'editable' : ''}`} ref={ref} style={{ width: `min(100%, 480px, ${(stage?.width || world.width) / (stage?.height || world.height) * 55}vh)`, height: 'auto' }} aria-label={stage ? 'Scan processing preview' : 'World map, green start and coral finish'} onPointerDown={onPaint ? e => { if (held.current !== null || (e.pointerType === 'mouse' && e.button !== 0)) return; e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); held.current = e.pointerId; const p = point(e); previous.current = p; onPaint(p, p); } : undefined} onPointerMove={onPaint ? e => { if (held.current !== e.pointerId)
        return; const p = point(e); onPaint(p, previous.current); previous.current = p; } : undefined} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}/>;
}
