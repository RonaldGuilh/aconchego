import { describe, expect, it } from 'vitest';
import { parseExifDateTime, takenAtFrom } from '../src/lib/exif';

describe('data original da foto (EXIF)', () => {
  it('lê o formato do Android (chaves na raiz)', () => {
    const r = takenAtFrom({ DateTimeOriginal: '2026:12:12 09:41:05', Make: 'x' });
    expect(r.source).toBe('exif');
    expect(r.date).toEqual(new Date(2026, 11, 12, 9, 41, 5));
  });
  it('lê o formato do iPhone (bloco {Exif}) com fuso', () => {
    const r = takenAtFrom({ '{Exif}': { DateTimeOriginal: '2026:12:12 09:41:05', OffsetTimeOriginal: '-03:00' }, '{TIFF}': {} });
    expect(r.date.toISOString()).toBe('2026-12-12T12:41:05.000Z');
  });
  it('ignora datas zeradas de câmeras sem relógio e usa a data do arquivo', () => {
    const r = takenAtFrom({ DateTimeOriginal: '0000:00:00 00:00:00' }, new Date(2026, 0, 2).getTime());
    expect(r).toEqual({ date: new Date(2026, 0, 2), source: 'file' });
  });
  it('ignora data no futuro', () => {
    const now = new Date(2027, 0, 1);
    expect(takenAtFrom({ DateTimeOriginal: '2030:01:01 00:00:00' }, null, now).source).toBe('file');
  });
  it('sem EXIF e sem data de arquivo usa agora', () => {
    const now = new Date(2027, 0, 1);
    expect(takenAtFrom(null, null, now)).toEqual({ date: now, source: 'file' });
  });
  it('formato inválido devolve nulo', () => {
    expect(parseExifDateTime('ontem')).toBeNull();
  });
});
