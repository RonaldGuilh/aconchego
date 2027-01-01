// Junta pedidos de links num lote (até 100 por vez) e guarda até perto de vencer.
import { backend } from './index';
import type { Variant } from './types';

const TTL = 4 * 60_000; // links valem 5 min; renova com folga
const cache = new Map<string, { url: string; at: number }>();
const pending = new Map<Variant, Map<string, ((u: string | null) => void)[]>>();
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush() {
  timer = null;
  const batches = [...pending.entries()];
  pending.clear();
  for (const [variant, waiters] of batches) {
    const ids = [...waiters.keys()];
    for (let i = 0; i < ids.length; i += 100) {
      const chunk = ids.slice(i, i + 100);
      let urls: Record<string, string> = {};
      try {
        urls = await backend.signUrls(chunk, variant);
      } catch {
        /* sem rede: as fotos aparecem do cache, se houver */
      }
      for (const id of chunk) {
        const u = urls[id] ?? null;
        if (u) cache.set(`${id}:${variant}`, { url: u, at: Date.now() });
        waiters.get(id)!.forEach((w) => w(u));
      }
    }
  }
}

export function signedUrl(id: string, variant: Variant): Promise<string | null> {
  const hit = cache.get(`${id}:${variant}`);
  if (hit && (backend.demo || Date.now() - hit.at < TTL)) return Promise.resolve(hit.url);
  return new Promise((resolve) => {
    if (!pending.has(variant)) pending.set(variant, new Map());
    const m = pending.get(variant)!;
    m.set(id, [...(m.get(id) ?? []), resolve]);
    timer ??= setTimeout(flush, 30);
  });
}

export function forgetUrls() {
  cache.clear();
}
