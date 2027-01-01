// Envio pelo navegador, com progresso (XHR).
export async function putFile(session: string, file: { uri: string; size: number; mime: string }, onProgress: (sent: number) => void): Promise<string> {
  const blob = await (await fetch(file.uri)).blob();
  return new Promise((ok, fail) => {
    const x = new XMLHttpRequest();
    x.open('PUT', session);
    x.setRequestHeader('Content-Type', file.mime);
    x.upload.onprogress = (e) => onProgress(e.loaded);
    x.onload = () => (x.status === 200 || x.status === 201 ? ok(JSON.parse(x.responseText).id) : fail(new Error(`envio recusado (${x.status})`)));
    x.onerror = () => fail(new Error('conexão caiu'));
    x.send(blob);
  });
}
