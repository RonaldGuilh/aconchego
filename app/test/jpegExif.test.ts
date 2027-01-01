import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { takenAtFrom } from '../src/lib/exif';
import { exifFromJpeg } from '../src/lib/jpegExif';

const buf = (f: string) => { const b = readFileSync(new URL(f, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

describe('EXIF lido do próprio JPEG (versão web)', () => {
  it('encontra a data original e o fuso', () => {
    const e = exifFromJpeg(buf('./fixture-exif.jpg'))!;
    expect(e.DateTimeOriginal).toBe('2026:11:20 09:41:05');
    expect(takenAtFrom(e).date.toISOString()).toBe('2026-11-20T12:41:05.000Z');
  });
  it('foto sem EXIF devolve nulo', () => {
    expect(exifFromJpeg(buf('./fixture-sem-exif.jpg'))).toBeNull();
  });
  it('arquivo que não é JPEG devolve nulo sem quebrar', () => {
    expect(exifFromJpeg(new Uint8Array([1, 2, 3, 4, 5]).buffer)).toBeNull();
  });
});
