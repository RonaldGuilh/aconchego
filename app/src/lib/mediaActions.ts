// Salvar no aparelho e enviar para fora do app (iPhone e Android).
import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';

async function download(url: string, name: string): Promise<File> {
  const dir = new Directory(Paths.cache, 'aconchego-envio');
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = new File(dir, name);
  if (dest.exists) dest.delete();
  return File.downloadFileAsync(url, dest);
}

/** Baixa a foto original e salva na galeria. */
export async function saveToDevice(url: string, name: string): Promise<'saved' | 'denied'> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) return 'denied';
  const f = await download(url, name);
  try {
    await MediaLibrary.saveToLibraryAsync(f.uri);
  } finally {
    f.delete();
  }
  return 'saved';
}

export const canShareOut = true;

/** Abre o "compartilhar" do celular com a foto (WhatsApp, e-mail…). */
export async function shareOut(url: string, name: string) {
  const f = await download(url, name);
  await Sharing.shareAsync(f.uri, { mimeType: 'image/jpeg', dialogTitle: 'Enviar foto' });
}
