// Prepara a foto no aparelho: hash para duplicados, data original, versão de exibição (2048 px)
// e miniatura (400 px). As duas cópias são JPEG recodificados, sem EXIF e portanto sem GPS.
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { takenAtFrom } from './exif';
import { PermanentError, type Prepared, type QueueItem } from './uploadQueue';

export const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function resized(uri: string, w: number, h: number, max: number, compress: number) {
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(w, h) > max) ctx.resize(w >= h ? { width: max } : { height: max });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ compress, format: SaveFormat.JPEG });
  return { uri: out.uri, size: new File(out.uri).size ?? 0, mime: 'image/jpeg' };
}

export async function prepareFile(item: QueueItem): Promise<Prepared> {
  const original = new File(item.sourceUri);
  if (!original.exists) throw new PermanentError('A foto não está mais no aparelho. Escolha de novo.');
  const sha256 = hex(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, await original.arrayBuffer()));
  const taken = takenAtFrom(item.exif, item.fileModified);
  const base = await ImageManipulator.manipulate(item.sourceUri).renderAsync();
  const { width, height } = base;
  const mime = item.mime || 'image/jpeg';
  return {
    sha256,
    takenAt: taken.date.toISOString(),
    takenAtSource: taken.source,
    mime,
    kind: 'photo',
    width,
    height,
    files: {
      original: { uri: item.sourceUri, size: original.size ?? 0, mime },
      display: await resized(item.sourceUri, width, height, 2048, 0.85),
      thumb: await resized(item.sourceUri, width, height, 400, 0.7),
    },
  };
}
