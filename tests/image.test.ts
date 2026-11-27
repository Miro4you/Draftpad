import { describe, expect, it } from 'vitest';
import { entityBox, validateFile } from '../src/core/document';
import { insideImage } from '../src/core/image';
import { project } from '../src/core/curves';
import { transformEntity } from '../src/core/transform';
import type { ImageEntity } from '../src/core/types';
import { recordVector } from '../src/export/export';
import { toPdf, toSvg } from '../src/export/vector';

// 1×1-Pixel-JPEG
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z';
const style = { pen: 'pencil', weight: 'thick', line: 'solid' } as unknown as ImageEntity['style'];
const img: ImageEntity = { id: 'i', layerId: 'l', z: 0, style, kind: 'image', a: { x: 10, y: 10 }, b: { x: 50, y: 10 }, c: { x: 10, y: 40 }, src: JPEG, pw: 1, ph: 1 };

describe('Bilder', () => {
  it('werden überall getroffen und haben ihren Rahmen als Ausdehnung', () => {
    expect(insideImage(img, { x: 30, y: 25 })).toBe(true);
    expect(insideImage(img, { x: 60, y: 25 })).toBe(false);
    expect(project(img, { x: 30, y: 25 }).d).toBe(0);
    const b = entityBox(img);
    expect([b.minX, b.minY, b.maxX, b.maxY]).toEqual([10, 10, 50, 40]);
  });

  it('lassen sich verschieben, drehen und spiegeln (Ecken werden mittransformiert)', () => {
    const moved = transformEntity(img, { a: 1, b: 0, c: 0, d: 1, e: 5, f: -5 }) as ImageEntity;
    expect(moved.a).toEqual({ x: 15, y: 5 });
    expect(moved.c).toEqual({ x: 15, y: 35 });
    const mirrored = transformEntity(img, { a: -1, b: 0, c: 0, d: 1, e: 0, f: 0 }) as ImageEntity;
    expect(mirrored.b).toEqual({ x: -50, y: 10 });
  });

  it('bleiben beim Speichern und Laden erhalten', () => {
    const file = { format: 'skizzen-cad', version: 1, layers: [{ id: 'l', name: 'Ebene', visible: true, locked: false }], activeLayerId: 'l', entities: [img] };
    const back = validateFile(JSON.parse(JSON.stringify(file)));
    expect(back.entities.find((e) => e.kind === 'image')).toBeTruthy();
    const broken = validateFile({ ...file, entities: [{ ...img, src: 'javascript:alert(1)' }] });
    expect(broken.entities.some((e) => e.kind === 'image')).toBe(false);
  });

  it('kommen in den SVG- und PDF-Export', () => {
    const rec = recordVector([{ e: img, alpha: 1 }]);
    const page = { minX: 0, minY: 0, width: 100, height: 100, background: '#ffffff' };
    expect(toSvg(rec, page)).toContain('<image href="data:image/jpeg');
    const pdf = new TextDecoder('latin1').decode(toPdf(rec, page));
    expect(pdf).toContain('/Subtype /Image');
    expect(pdf).toContain('/DCTDecode');
    expect(pdf).toContain('/Im1 Do');
  });
});
