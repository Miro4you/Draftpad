/**
 * Raster images in a drawing (photo of a part, screenshot, scan).
 * Stored as JPEG data URL in the entity; drawn into the parallelogram a, b, c.
 */
import type { Vec } from './geom';
import type { ImageEntity } from './types';

/** All four corners: a (top left), b (top right), d (bottom right), c (bottom left). */
export function imageCorners(e: ImageEntity): [Vec, Vec, Vec, Vec] {
  const d = { x: e.b.x + e.c.x - e.a.x, y: e.b.y + e.c.y - e.a.y };
  return [e.a, e.b, d, e.c];
}

/** Outline of the picture (for selection, hit tests, bounding boxes). */
export function imageSegments(e: ImageEntity): [Vec, Vec][] {
  const [a, b, d, c] = imageCorners(e);
  return [
    [a, b],
    [b, d],
    [d, c],
    [c, a],
  ];
}

/** Point inside the picture (pictures are hit anywhere, like hatches). */
export function insideImage(e: ImageEntity, p: Vec): boolean {
  const u = { x: e.b.x - e.a.x, y: e.b.y - e.a.y };
  const v = { x: e.c.x - e.a.x, y: e.c.y - e.a.y };
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) < 1e-12) return false;
  const qx = p.x - e.a.x;
  const qy = p.y - e.a.y;
  const s = (qx * v.y - qy * v.x) / det;
  const t = (u.x * qy - u.y * qx) / det;
  return s >= 0 && s <= 1 && t >= 0 && t <= 1;
}

// ---- drawing -------------------------------------------------------------------------------

const cache = new Map<string, HTMLImageElement>();
let onLoaded: (() => void) | null = null;

/** Called once a picture has finished loading (the app redraws then). */
export function setImageLoadedHook(fn: (() => void) | null): void {
  onLoaded = fn;
}

function picture(src: string): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  let img = cache.get(src);
  if (!img) {
    img = new Image();
    img.onload = () => onLoaded?.();
    img.src = src;
    cache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/** Something that can record a picture (the vector exporter). */
interface ImageSink {
  recordImage(e: ImageEntity, alpha: number): void;
}

/**
 * Draw the picture into a canvas context in world coordinates. The vector exporter records it
 * instead (SVG/PDF). Until the picture has loaded, a light frame stands in for it.
 */
export function drawImageEntity(ctx: CanvasRenderingContext2D, e: ImageEntity, alpha = 1): void {
  const sink = ctx as unknown as Partial<ImageSink>;
  if (typeof sink.recordImage === 'function') {
    sink.recordImage(e, alpha);
    return;
  }
  const img = picture(e.src);
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (img) {
    const ux = (e.b.x - e.a.x) / img.naturalWidth;
    const uy = (e.b.y - e.a.y) / img.naturalWidth;
    const vx = (e.c.x - e.a.x) / img.naturalHeight;
    const vy = (e.c.y - e.a.y) / img.naturalHeight;
    ctx.transform(ux, uy, vx, vy, e.a.x, e.a.y);
    ctx.drawImage(img, 0, 0);
  } else {
    const [a, b, d, c] = imageCorners(e);
    ctx.fillStyle = 'rgba(128,128,128,0.15)';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(d.x, d.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---- inserting -----------------------------------------------------------------------------

/** Longest side of stored pictures (px) – keeps drawings small enough for the online storage. */
const MAX_PX = 1600;

/**
 * Read an image file (or clipboard image) and turn it into a JPEG data URL, scaled down to at
 * most MAX_PX on the longer side. Transparent areas become white (JPEG has no alpha).
 */
export async function loadImageFile(file: Blob): Promise<{ src: string; pw: number; ph: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Das Bild lässt sich nicht lesen.'));
      i.src = url;
    });
    const k = Math.min(1, MAX_PX / Math.max(img.naturalWidth, img.naturalHeight));
    const pw = Math.max(1, Math.round(img.naturalWidth * k));
    const ph = Math.max(1, Math.round(img.naturalHeight * k));
    const cv = document.createElement('canvas');
    cv.width = pw;
    cv.height = ph;
    const c = cv.getContext('2d')!;
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, pw, ph);
    c.drawImage(img, 0, 0, pw, ph);
    return { src: cv.toDataURL('image/jpeg', 0.85), pw, ph };
  } finally {
    URL.revokeObjectURL(url);
  }
}
