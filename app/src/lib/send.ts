// Envio de um arquivo para a sessão retomável do Google Drive (iOS/Android).
// No iOS a sessão nativa é "background": continua mesmo com o app em segundo plano.
import { File } from 'expo-file-system';

export async function putFile(session: string, file: { uri: string; size: number; mime: string }, onProgress: (sent: number) => void): Promise<string> {
  const res = await new File(file.uri).upload(session, {
    httpMethod: 'PUT',
    headers: { 'Content-Type': file.mime },
    onProgress: (p) => onProgress(p.bytesSent),
  });
  if (res.status !== 200 && res.status !== 201) throw new Error(`envio recusado (${res.status})`);
  return (JSON.parse(res.body) as { id: string }).id;
}
