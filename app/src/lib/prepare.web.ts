// Versão web: usa canvas do navegador para gerar as cópias (também sem EXIF).
import { takenAtFrom } from './exif';
import { exifFromJpeg } from './jpegExif';
import { PermanentError, type Prepared, type QueueItem } from './uploadQueue';

export const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => fail(new Error('não foi possível abrir a imagem'));
    img.src = url;
  });
}

async function resized(img: HTMLImageElement, max: number, quality: number) {
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s);
  c.height = Math.round(img.naturalHeight * s);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((ok) => c.toBlob((b) => ok(b!), 'image/jpeg', quality));
  return { uri: URL.createObjectURL(blob), size: blob.size, mime: 'image/jpeg' };
}

export async function prepareFile(item: QueueItem): Promise<Prepared> {
  let blob: Blob;
  try {
    blob = await (await fetch(item.sourceUri)).blob();
  } catch {
    throw new PermanentError('A foto não está mais disponível neste navegador. Escolha de novo.');
  }
  const bytes = await blob.arrayBuffer();
  const sha256 = hex(await crypto.subtle.digest('SHA-256', bytes));
  const taken = takenAtFrom(item.exif ?? exifFromJpeg(bytes), item.fileModified);
  const img = await loadImage(item.sourceUri);
  const mime = item.mime || blob.type || 'image/jpeg';
  return {
    sha256,
    takenAt: taken.date.toISOString(),
    takenAtSource: taken.source,
    mime,
    kind: 'photo',
    width: img.naturalWidth,
    height: img.naturalHeight,
    files: {
      original: { uri: item.sourceUri, size: blob.size, mime },
      display: await resized(img, 2048, 0.85),
      thumb: await resized(img, 400, 0.7),
    },
  };
}
