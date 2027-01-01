// Leitor mínimo de EXIF para JPEG (usado na web, onde o seletor de fotos não devolve EXIF).
// Lê só as datas: DateTimeOriginal, OffsetTimeOriginal e DateTime.
const TAGS: Record<number, string> = { 0x0132: 'DateTime', 0x9003: 'DateTimeOriginal', 0x9004: 'DateTimeDigitized', 0x9011: 'OffsetTimeOriginal' };

export function exifFromJpeg(buf: ArrayBuffer): Record<string, string> | null {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let p = 2;
  while (p + 4 <= v.byteLength) {
    const marker = v.getUint16(p);
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return null; // início da imagem: sem EXIF
    const len = v.getUint16(p + 2);
    if (marker === 0xffe1 && p + 10 <= v.byteLength && v.getUint32(p + 4) === 0x45786966 && v.getUint16(p + 8) === 0) {
      return readTiff(v, p + 10, Math.min(v.byteLength, p + 2 + len));
    }
    p += 2 + len;
  }
  return null;
}

function readTiff(v: DataView, start: number, end: number): Record<string, string> | null {
  if (start + 8 > end) return null;
  const le = v.getUint16(start) === 0x4949;
  const u16 = (o: number) => v.getUint16(start + o, le);
  const u32 = (o: number) => v.getUint32(start + o, le);
  const out: Record<string, string> = {};
  const ascii = (off: number, count: number) => {
    let s = '';
    for (let i = 0; i < count && start + off + i < end; i++) {
      const ch = v.getUint8(start + off + i);
      if (!ch) break;
      s += String.fromCharCode(ch);
    }
    return s;
  };
  const readIfd = (off: number, depth: number) => {
    if (depth > 2 || start + off + 2 > end) return;
    const n = u16(off);
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12;
      if (start + e + 12 > end) return;
      const tag = u16(e), typ = u16(e + 2), count = u32(e + 4);
      if (tag === 0x8769) readIfd(u32(e + 8), depth + 1); // ponteiro para o bloco Exif
      else if (TAGS[tag] && typ === 2) out[TAGS[tag]] = ascii(count > 4 ? u32(e + 8) : e + 8, count);
    }
  };
  readIfd(u32(4), 0);
  return Object.keys(out).length ? out : null;
}
