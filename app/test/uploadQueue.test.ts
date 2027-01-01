import { describe, expect, it } from 'vitest';
import { PermanentError, UploadQueue, summarize, type Prepared, type QueueItem, type Store, type Transport } from '../src/lib/uploadQueue';
import type { Variant } from '../src/lib/types';

class MemStore implements Store {
  data: QueueItem[] | null = null;
  async load() { return this.data ? JSON.parse(JSON.stringify(this.data)) : null; }
  async save(items: QueueItem[]) { this.data = JSON.parse(JSON.stringify(items)); }
}

// Relógio falso: o tempo só anda quando o teste manda (advance).
function fakeClock() {
  let t = 0;
  let timers: { at: number; fn: () => void }[] = [];
  return {
    now: () => t,
    sleep: (ms: number) => new Promise<void>((fn) => { timers.push({ at: t + ms, fn }); }),
    advance: (ms: number) => { t += ms; const due = timers.filter((x) => x.at <= t); timers = timers.filter((x) => x.at > t); due.forEach((x) => x.fn()); },
  };
}

type Opts = { failSends?: number; failBegin?: number; serverDuplicates?: string[]; expireOnce?: boolean; permanent?: boolean };
function fakeTransport(o: Opts = {}) {
  const log: string[] = [];
  const drive = new Map<string, number>(); // sessão → bytes recebidos
  let failSends = o.failSends ?? 0, failBegin = o.failBegin ?? 0, expire = o.expireOnce ?? false, n = 0;
  const completed: Record<string, Record<Variant, string>> = {};
  const t: Transport = {
    async prepare(item) {
      const sha = item.sourceUri.replace(/\W/g, '').padEnd(64, '0').slice(0, 64);
      const f = (size: number) => ({ uri: item.sourceUri, size, mime: 'image/jpeg' });
      return { sha256: sha, takenAt: '2026-12-12T12:00:00Z', takenAtSource: 'exif', mime: 'image/jpeg', kind: 'photo', files: { original: f(3000), display: f(600), thumb: f(50) } } as Prepared;
    },
    async begin(item, p) {
      log.push('begin ' + item.fileName);
      if (o.permanent) throw new PermanentError('sem permissão');
      if (failBegin-- > 0) throw new Error('sem internet');
      if (o.serverDuplicates?.includes(item.sourceUri)) return { duplicate: true, mediaId: 'existente' };
      const id = 'm-' + p.sha256.slice(0, 6);
      const s = (v: Variant) => `s${++n}-${v}`;
      return { duplicate: false, mediaId: id, sessions: { original: s('original'), display: s('display'), thumb: s('thumb') } };
    },
    async send(session, file, onProgress) {
      onProgress(file.size / 2);
      drive.set(session, file.size / 2);
      if (failSends-- > 0) throw new Error('conexão caiu');
      onProgress(file.size);
      drive.set(session, file.size);
      log.push('send ' + session);
      return 'file-' + session;
    },
    async status(session, size) {
      if (expire) { expire = false; return { expired: true }; }
      const got = drive.get(session) ?? 0;
      return got >= size ? { done: true, fileId: 'file-' + session } : { done: false, received: got };
    },
    async complete(mediaId, files) { completed[mediaId] = files; log.push('complete ' + mediaId); },
  };
  return { t, log, completed };
}

const files = (...names: string[]) => names.map((n) => ({ uri: `file:///${n}`, fileName: n }));

describe('fila de envio', () => {
  it('envia um lote inteiro e mostra o progresso', async () => {
    const clock = fakeClock(); const { t, completed } = fakeTransport();
    const q = new UploadQueue(t, new MemStore(), { clock });
    const progress: number[] = [];
    q.subscribe((items) => progress.push(summarize(items, false).progress));
    await q.add('fam', ['h'], files('a.jpg', 'b.jpg', 'c.jpg'));
    await q.idle();
    expect(q.items.map((i) => i.state)).toEqual(['done', 'done', 'done']);
    expect(Object.keys(completed)).toHaveLength(3);
    expect(progress.some((p) => p > 0 && p < 1)).toBe(true);
    expect(summarize(q.items, false).progress).toBe(1);
  });

  it('avisa duplicado dentro do mesmo lote e não envia duas vezes', async () => {
    const clock = fakeClock(); const { t, log } = fakeTransport();
    const q = new UploadQueue(t, new MemStore(), { clock, concurrency: 1 });
    await q.add('fam', ['h'], [{ uri: 'file:///igual', fileName: 'IMG_1' }, { uri: 'file:///igual', fileName: 'IMG_1 cópia' }]);
    await q.idle();
    expect(q.items.map((i) => i.state)).toEqual(['done', 'duplicate']);
    expect(log.filter((l) => l.startsWith('begin'))).toHaveLength(1);
  });

  it('avisa duplicado de foto que já estava no álbum', async () => {
    const clock = fakeClock(); const { t, log } = fakeTransport({ serverDuplicates: ['file:///velha.jpg'] });
    const q = new UploadQueue(t, new MemStore(), { clock });
    await q.add('fam', ['h'], files('velha.jpg'));
    await q.idle();
    expect(q.items[0].state).toBe('duplicate');
    expect(log.some((l) => l.startsWith('send'))).toBe(false);
  });

  it('retoma depois de a conexão cair, sem reenviar o que já chegou', async () => {
    const clock = fakeClock(); const { t, log, completed } = fakeTransport({ failSends: 1 });
    const q = new UploadQueue(t, new MemStore(), { clock });
    await q.add('fam', ['h'], files('a.jpg'));
    await q.idle();
    expect(q.items[0].state).toBe('error');
    expect(q.items[0].nextAttemptAt).toBe(clock.now() + 2000);
    clock.advance(2000); q.pump(); await q.idle();
    expect(q.items[0].state).toBe('done');
    expect(log.filter((l) => l.startsWith('begin'))).toHaveLength(1); // mesma reserva
    expect(Object.values(completed)[0].original).toMatch(/^file-s1-original$/);
  });

  it('continua de onde parou depois de o app ser fechado no meio do envio', async () => {
    const store = new MemStore(); const clock = fakeClock();
    const a = fakeTransport({ failSends: 99 });
    const q1 = new UploadQueue(a.t, store, { clock });
    await q1.add('fam', ['h'], files('a.jpg', 'b.jpg'));
    await q1.idle();
    // "app fechado": cria outra fila com o mesmo armazenamento
    const b = fakeTransport();
    const q2 = new UploadQueue(b.t, store, { clock });
    clock.advance(10_000);
    await q2.restore(); await q2.idle();
    expect(q2.items.map((i) => i.state)).toEqual(['done', 'done']);
  });

  it('se a sessão do Drive venceu, pede sessões novas para a mesma foto', async () => {
    const clock = fakeClock(); const { t, log } = fakeTransport({ failSends: 1, expireOnce: true });
    const q = new UploadQueue(t, new MemStore(), { clock });
    await q.add('fam', ['h'], files('a.jpg'));
    await q.idle(); clock.advance(2000); q.pump(); await q.idle();
    clock.advance(4000); q.pump(); await q.idle();
    expect(q.items[0].state).toBe('done');
    expect(log.filter((l) => l.startsWith('begin'))).toHaveLength(2);
    expect(new Set(log.filter((l) => l.startsWith('complete')))).toEqual(new Set(['complete m-fileaj']));
  });

  it('erro de permissão não fica tentando para sempre', async () => {
    const clock = fakeClock(); const { t } = fakeTransport({ permanent: true });
    const q = new UploadQueue(t, new MemStore(), { clock });
    await q.add('fam', ['h'], files('a.jpg'));
    await q.idle();
    expect(q.items[0]).toMatchObject({ state: 'failed', error: 'sem permissão' });
  });

  it('pausar segura a fila e continuar retoma', async () => {
    const clock = fakeClock(); const { t } = fakeTransport();
    const q = new UploadQueue(t, new MemStore(), { clock });
    q.pause();
    await q.add('fam', ['h'], files('a.jpg'));
    await q.idle();
    expect(q.items[0].state).toBe('queued');
    q.resume(); await q.idle();
    expect(q.items[0].state).toBe('done');
  });

  it('espera cada vez mais entre tentativas, até 5 minutos', async () => {
    const { backoff } = await import('../src/lib/uploadQueue');
    expect([1, 2, 3, 10, 20].map(backoff)).toEqual([2000, 4000, 8000, 300000, 300000]);
  });
});
