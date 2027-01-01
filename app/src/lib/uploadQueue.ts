// Fila de envio: em lote, com progresso, retomada após falha ou após o app ser fechado,
// e aviso de duplicados. Não depende de React Native: o transporte e o armazenamento são injetados,
// o que permite testar tudo em Node.
import type { Variant } from './types';

export const VARIANTS: Variant[] = ['original', 'display', 'thumb'];

export type Prepared = {
  sha256: string;
  takenAt: string;
  takenAtSource: 'exif' | 'file';
  mime: string;
  kind: 'photo' | 'video';
  width?: number;
  height?: number;
  files: Record<Variant, { uri: string; size: number; mime: string }>;
};

export type ItemState = 'queued' | 'preparing' | 'uploading' | 'done' | 'duplicate' | 'error' | 'failed';

export type QueueItem = {
  id: string;
  familyId: string;
  childIds: string[];
  sourceUri: string;
  fileName: string;
  mime?: string | null;
  exif?: Record<string, unknown> | null;
  fileModified?: number | null;
  state: ItemState;
  prepared?: Prepared;
  mediaId?: string;
  sessions?: Partial<Record<Variant, string>>;
  fileIds: Partial<Record<Variant, string>>;
  sent: Partial<Record<Variant, number>>;
  attempts: number;
  nextAttemptAt?: number;
  error?: string;
  addedAt: number;
};

export class PermanentError extends Error {}

export interface Transport {
  prepare(item: QueueItem): Promise<Prepared>;
  begin(item: QueueItem, p: Prepared): Promise<{ duplicate: true; mediaId: string } | { duplicate: false; mediaId: string; sessions: Record<Variant, string> }>;
  /** Envia um arquivo para a sessão retomável e devolve o ID do arquivo criado. */
  send(sessionUrl: string, file: { uri: string; size: number; mime: string }, onProgress: (sent: number) => void): Promise<string>;
  /** Pergunta à sessão se o arquivo já chegou inteiro (retomada). */
  status(sessionUrl: string, size: number): Promise<{ done: true; fileId: string } | { done: false; received: number } | { expired: true }>;
  complete(mediaId: string, fileIds: Record<Variant, string>): Promise<void>;
}

export interface Store {
  load(): Promise<QueueItem[] | null>;
  save(items: QueueItem[]): Promise<void>;
}

export type Clock = { now(): number; sleep(ms: number): Promise<void> };
const realClock: Clock = { now: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };

export function backoff(attempt: number): number {
  return Math.min(5 * 60_000, 2000 * 2 ** Math.max(0, attempt - 1));
}

export function progressOf(item: QueueItem): number {
  if (item.state === 'done' || item.state === 'duplicate') return 1;
  const p = item.prepared;
  if (!p) return 0;
  const total = VARIANTS.reduce((s, v) => s + p.files[v].size, 0) || 1;
  const sent = VARIANTS.reduce((s, v) => s + (item.fileIds[v] ? p.files[v].size : Math.min(item.sent[v] ?? 0, p.files[v].size)), 0);
  return Math.min(0.99, sent / total);
}

export type QueueSummary = { total: number; done: number; duplicates: number; errors: number; active: number; progress: number; paused: boolean };

export function summarize(items: QueueItem[], paused: boolean): QueueSummary {
  const live = items.filter((i) => i.state !== 'failed');
  return {
    total: items.length,
    done: items.filter((i) => i.state === 'done').length,
    duplicates: items.filter((i) => i.state === 'duplicate').length,
    errors: items.filter((i) => i.state === 'error' || i.state === 'failed').length,
    active: items.filter((i) => ['queued', 'preparing', 'uploading', 'error'].includes(i.state)).length,
    progress: live.length ? live.reduce((s, i) => s + progressOf(i), 0) / live.length : 0,
    paused,
  };
}

let seq = 0;
const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export class UploadQueue {
  items: QueueItem[] = [];
  paused = false;
  private running = 0;
  private listeners = new Set<(items: QueueItem[]) => void>();
  private loaded = false;

  constructor(private transport: Transport, private store: Store, private opts: { concurrency?: number; clock?: Clock } = {}) {}

  private get clock() {
    return this.opts.clock ?? realClock;
  }

  subscribe(fn: (items: QueueItem[]) => void) {
    this.listeners.add(fn);
    fn(this.items);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const snap = this.items.map((i) => ({ ...i }));
    this.listeners.forEach((l) => l(snap));
  }

  private async persist() {
    this.emit();
    try {
      await this.store.save(this.items);
    } catch {
      /* sem armazenamento: a fila ainda funciona enquanto o app estiver aberto */
    }
  }

  /** Recupera a fila salva (após o app ser fechado) e retoma o que não terminou. */
  async restore() {
    if (this.loaded) return;
    this.loaded = true;
    const saved = await this.store.load().catch(() => null);
    if (saved?.length) {
      this.items = saved.map((i) => (i.state === 'preparing' || i.state === 'uploading' ? { ...i, state: 'queued' } : i));
      await this.persist();
    }
    this.pump();
  }

  async add(familyId: string, childIds: string[], files: { uri: string; fileName?: string | null; mimeType?: string | null; exif?: Record<string, unknown> | null; lastModified?: number | null }[]) {
    const added = files.map<QueueItem>((f, n) => ({
      id: newId(),
      familyId,
      childIds,
      sourceUri: f.uri,
      fileName: f.fileName || `Foto ${this.items.length + n + 1}`,
      mime: f.mimeType ?? null,
      exif: f.exif ?? null,
      fileModified: f.lastModified ?? null,
      state: 'queued',
      fileIds: {},
      sent: {},
      attempts: 0,
      addedAt: this.clock.now(),
    }));
    this.items.push(...added);
    await this.persist();
    this.pump();
    return added;
  }

  pause() {
    this.paused = true;
    this.emit();
  }

  resume() {
    this.paused = false;
    for (const i of this.items) if (i.state === 'error') i.nextAttemptAt = 0;
    this.emit();
    this.pump();
  }

  retry(id: string) {
    const i = this.items.find((x) => x.id === id);
    if (i && (i.state === 'error' || i.state === 'failed')) {
      Object.assign(i, { state: 'queued', attempts: 0, error: undefined, nextAttemptAt: 0 });
      this.persist().then(() => this.pump());
    }
  }

  clearFinished() {
    this.items = this.items.filter((i) => i.state !== 'done' && i.state !== 'duplicate');
    return this.persist();
  }

  /** Espera a fila esvaziar (usado em testes). */
  async idle() {
    while (this.running > 0 || this.next()) await new Promise((r) => setTimeout(r, 0));
  }

  private next(): QueueItem | undefined {
    if (this.paused) return undefined;
    const now = this.clock.now();
    return this.items.find((i) => i.state === 'queued' || (i.state === 'error' && (i.nextAttemptAt ?? 0) <= now));
  }

  pump() {
    const max = this.opts.concurrency ?? 2;
    while (this.running < max) {
      const item = this.next();
      if (!item) break;
      item.state = 'preparing';
      this.running++;
      this.process(item)
        .catch(() => undefined)
        .finally(() => {
          this.running--;
          this.pump();
        });
    }
    // agenda a próxima tentativa de itens com erro
    const waiting = this.items.filter((i) => i.state === 'error').map((i) => i.nextAttemptAt ?? 0);
    if (waiting.length && this.running === 0 && !this.paused) {
      const wait = Math.max(0, Math.min(...waiting) - this.clock.now());
      this.clock.sleep(wait).then(() => this.pump());
    }
  }

  private duplicateInBatch(item: QueueItem, sha: string) {
    const at = this.items.indexOf(item);
    return this.items.some((o, n) => n < at && o.familyId === item.familyId && o.prepared?.sha256 === sha && o.state !== 'failed');
  }

  private async process(item: QueueItem) {
    try {
      await this.persist();
      if (!item.prepared) item.prepared = await this.transport.prepare(item);
      const p = item.prepared;
      if (this.duplicateInBatch(item, p.sha256)) {
        item.state = 'duplicate';
        return await this.persist();
      }

      if (!item.mediaId || !item.sessions) {
        const previous = item.mediaId;
        const r = await this.transport.begin(item, p);
        item.mediaId = r.mediaId;
        if (r.duplicate) {
          item.state = 'duplicate';
          return await this.persist();
        }
        item.sessions = r.sessions;
        // mesma reserva retomada: mantém os arquivos que já tinham chegado inteiros
        if (previous !== r.mediaId) item.fileIds = {};
        item.sent = {};
      }
      item.state = 'uploading';
      await this.persist();

      for (const v of VARIANTS) {
        if (item.fileIds[v]) continue;
        if (this.paused) throw new Error('pausado');
        const session = item.sessions![v]!;
        const file = p.files[v];
        if ((item.sent[v] ?? 0) > 0) {
          // envio já tinha começado: pergunta ao Drive o que chegou
          const st = await this.transport.status(session, file.size);
          if ('expired' in st) {
            item.sessions = undefined; // sessão vencida: pede sessões novas na mesma reserva
            throw new Error('sessão de envio vencida');
          }
          if (st.done) {
            item.fileIds[v] = st.fileId;
            await this.persist();
            continue;
          }
        }
        let last = 0;
        item.fileIds[v] = await this.transport.send(session, file, (sent) => {
          item.sent[v] = sent;
          if (sent - last > file.size / 20) {
            last = sent;
            this.emit();
          }
        });
        item.sent[v] = file.size;
        await this.persist();
      }

      await this.transport.complete(item.mediaId!, item.fileIds as Record<Variant, string>);
      item.state = 'done';
      item.error = undefined;
      await this.persist();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (this.paused && msg === 'pausado') {
        item.state = 'queued';
      } else if (e instanceof PermanentError) {
        item.state = 'failed';
        item.error = msg;
      } else {
        item.attempts++;
        item.state = 'error';
        item.error = msg;
        item.nextAttemptAt = this.clock.now() + backoff(item.attempts);
      }
      await this.persist();
    }
  }
}
