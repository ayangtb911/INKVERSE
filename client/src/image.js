import { MAX_SIDE, scanPixels } from '../../shared/vision.js';
export async function decodeImage(file) {
    if (file.size > 15 * 1024 * 1024)
        throw new Error('Image must be smaller than 15 MB.');
    if (!/^image\/(png|jpeg|webp|gif|bmp|avif)$/.test(file.type))
        throw new Error('Use PNG, JPEG, WebP, GIF, BMP or AVIF.');
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        const scale = Math.min(MAX_SIDE / img.naturalWidth, MAX_SIDE / img.naturalHeight, 1), width = Math.max(1, Math.round(img.naturalWidth * scale)), height = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        return { width, height, rgba: ctx.getImageData(0, 0, width, height).data, url: canvas.toDataURL('image/png') };
    }
    finally {
        URL.revokeObjectURL(url);
    }
}
export function scan(source, options) { return scanPixels(source.rgba, source.width, source.height, options); }
