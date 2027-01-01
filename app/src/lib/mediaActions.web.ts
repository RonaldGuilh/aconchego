// Na web: baixar vira um download do navegador; compartilhar usa o do navegador quando existe.
async function blobOf(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`erro ${res.status}`);
  return res.blob();
}

export async function saveToDevice(url: string, name: string): Promise<'saved' | 'denied'> {
  const blob = await blobOf(url);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  return 'saved';
}

type ShareNav = Navigator & { canShare?: (d: { files: File[] }) => boolean; share?: (d: { files: File[] }) => Promise<void> };
export const canShareOut = typeof navigator !== 'undefined' && typeof (navigator as ShareNav).canShare === 'function';

export async function shareOut(url: string, name: string) {
  const file = new File([await blobOf(url)], name, { type: 'image/jpeg' });
  const nav = navigator as ShareNav;
  if (!nav.canShare?.({ files: [file] }) || !nav.share) throw new Error('Este navegador não compartilha fotos. Use “Salvar no aparelho”.');
  await nav.share({ files: [file] });
}
