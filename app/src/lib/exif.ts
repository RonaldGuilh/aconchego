// Data original da foto a partir do EXIF devolvido pelo seletor de imagens.
// iOS devolve blocos aninhados ("{Exif}", "{TIFF}"); Android devolve as chaves direto.
export type TakenAt = { date: Date; source: 'exif' | 'file' };

const KEYS = ['DateTimeOriginal', 'DateTimeDigitized', 'DateTime'];
const OFFSET_KEYS = ['OffsetTimeOriginal', 'OffsetTimeDigitized', 'OffsetTime'];

function find(exif: Record<string, unknown>, keys: string[]): string | null {
  for (const k of keys) {
    const v = exif[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  for (const v of Object.values(exif)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const hit = find(v as Record<string, unknown>, keys);
      if (hit) return hit;
    }
  }
  return null;
}

/** "2026:12:12 09:41:05" (+ "-03:00" opcional) → Date. Sem fuso, assume a hora local do aparelho. */
export function parseExifDateTime(value: string, offset?: string | null): Date | null {
  const m = /^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = [+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0)];
  if (y < 1900 || mo < 1 || mo > 12 || d < 1 || d > 31) return null; // "0000:00:00 00:00:00" de câmeras sem relógio
  const o = offset ? /^([+-])(\d{2}):?(\d{2})$/.exec(offset.trim()) : null;
  if (o) {
    const sign = o[1] === '-' ? -1 : 1;
    const utc = Date.UTC(y, mo - 1, d, h, mi, s) - sign * (+o[2] * 60 + +o[3]) * 60_000;
    return new Date(utc);
  }
  return new Date(y, mo - 1, d, h, mi, s);
}

export function takenAtFrom(exif: Record<string, unknown> | null | undefined, fileModified?: number | null, now = new Date()): TakenAt {
  if (exif) {
    const raw = find(exif, KEYS);
    const date = raw ? parseExifDateTime(raw, find(exif, OFFSET_KEYS)) : null;
    if (date && date.getTime() <= now.getTime() + 864e5) return { date, source: 'exif' };
  }
  if (fileModified && fileModified > 0 && fileModified <= now.getTime() + 864e5) return { date: new Date(fileModified), source: 'file' };
  return { date: now, source: 'file' };
}
