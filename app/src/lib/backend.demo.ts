// Modo demonstração: tudo acontece neste aparelho, sem servidor. Serve para ver o app funcionando
// antes de criar as contas no Supabase, no Google e na Cloudflare.
import type { Backend, Session } from './backend';
import { AppError } from './backend';
import { prepareFile } from './prepare';
import { samplePhoto } from './samplePhotos';
import type { Child, Family, Media, Member, Variant } from './types';
import type { Transport } from './uploadQueue';

export const DEMO_CODE = '123456';

type Db = {
  session: Session | null;
  consent: boolean;
  name: string;
  family: (Family & { ownerId: string }) | null;
  children: Child[];
  media: Media[];
  urls: Record<string, { thumb: string; display?: string }>;
  hashes: Record<string, string>;
  seeded?: boolean;
};

const KEY = 'aconchego-demo-v1';
const empty = (): Db => ({ session: null, consent: false, name: '', family: null, children: [], media: [], urls: {}, hashes: {} });

function load(): Db {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (raw) return { ...empty(), ...JSON.parse(raw) };
  } catch {
    /* sem armazenamento local: começa do zero */
  }
  return empty();
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let n = 0;
const uid = () => `${Date.now().toString(16)}-${(n++).toString(16)}-0000-0000-${Math.random().toString(16).slice(2, 14).padEnd(12, '0')}`;

export type DemoBackend = Backend & { seed(today?: Date): Promise<void> };

export function createDemoBackend(): DemoBackend {
  let db = load();
  const listeners = new Set<(s: Session | null) => void>();
  const blobUrls: Record<string, string> = {};

  function save() {
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(db));
    } catch {
      /* cheio ou indisponível: segue só na memória */
    }
  }

  function requireFamily() {
    if (!db.family) throw new AppError('Crie a família primeiro.');
    return db.family;
  }

  const sessions: Record<string, { mediaId: string; variant: Variant }> = {};

  const transport: Transport = {
    prepare: prepareFile,
    async begin(item, p) {
      await wait(250);
      const f = requireFamily();
      if (!f.driveConnected) throw new AppError('Conecte o Google Drive na aba Família antes de enviar.');
      const existing = db.hashes[p.sha256];
      if (existing) return { duplicate: true, mediaId: existing };
      const mediaId = uid();
      db.media.push({ id: mediaId, familyId: f.id, kind: 'photo', status: 'uploading', takenAt: p.takenAt, takenAtSource: p.takenAtSource, childIds: item.childIds, width: p.width, height: p.height, uploaderId: db.session!.userId });
      db.hashes[p.sha256] = mediaId;
      const s = {} as Record<Variant, string>;
      for (const v of ['original', 'display', 'thumb'] as Variant[]) {
        const key = `demo://sessao/${mediaId}/${v}`;
        sessions[key] = { mediaId, variant: v };
        s[v] = key;
      }
      save();
      return { duplicate: false, mediaId, sessions: s };
    },
    async send(session, file, onProgress) {
      const steps = 8;
      for (let i = 1; i <= steps; i++) {
        await wait(120 + Math.min(file.size / 20000, 200));
        onProgress((file.size * i) / steps);
      }
      const s = sessions[session];
      if (s?.variant === 'display') blobUrls[s.mediaId] = file.uri;
      if (s?.variant === 'thumb') db.urls[s.mediaId] = { thumb: await toDataUrl(file.uri) };
      return `arquivo-${session.split('/').slice(-2).join('-')}`;
    },
    async status() {
      return { expired: true };
    },
    async complete(mediaId) {
      const m = db.media.find((x) => x.id === mediaId);
      if (m) m.status = 'ready';
      save();
    },
  };

  const api: Backend = {
    demo: true,
    async getSession() {
      return db.session;
    },
    onAuthChange(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    async sendCode(email) {
      await wait(400);
      if (!/^\S+@\S+\.\S+$/.test(email)) throw new AppError('Confira o e-mail.');
    },
    async verifyCode(email, code) {
      await wait(400);
      if (code.trim() !== DEMO_CODE) throw new AppError(`Código inválido. Na demonstração, use ${DEMO_CODE}.`);
      db.session = { userId: 'demo-' + email.toLowerCase(), email };
      save();
      listeners.forEach((l) => l(db.session));
    },
    async signOut() {
      db = empty();
      save();
      listeners.forEach((l) => l(null));
    },
    async hasConsent() {
      return db.consent;
    },
    async acceptConsent(name) {
      db.consent = true;
      db.name = name;
      save();
    },
    async myFamily() {
      return db.family;
    },
    async createFamily(name) {
      db.family = { id: uid(), name, role: 'admin', driveConnected: false, ownerId: db.session!.userId };
      save();
      return db.family.id;
    },
    async children() {
      return db.children;
    },
    async addChild(familyId, c) {
      db.children.push({ id: uid(), familyId, ...c });
      save();
    },
    async media() {
      return db.media.filter((m) => m.status !== 'uploading');
    },
    async setTakenAt(id, iso) {
      const m = db.media.find((x) => x.id === id);
      if (m) Object.assign(m, { takenAt: iso, takenAtSource: 'manual' });
      save();
    },
    async setChildren(id, childIds) {
      if (!childIds.length) throw new AppError('Escolha pelo menos um filho.');
      const m = db.media.find((x) => x.id === id);
      if (m) m.childIds = childIds;
      save();
    },
    async deleteMedia(id) {
      db.media = db.media.filter((x) => x.id !== id);
      for (const [h, mid] of Object.entries(db.hashes)) if (mid === id) delete db.hashes[h];
      save();
    },
    async members(): Promise<Member[]> {
      return db.session ? [{ userId: db.session.userId, name: db.name || db.session.email, role: 'admin', status: 'active' }] : [];
    },
    async driveConnectUrl() {
      await wait(700);
      const f = requireFamily();
      f.driveConnected = true;
      f.driveEmail = db.session?.email ?? null;
      save();
      return '';
    },
    async signUrls(ids, variant) {
      const out: Record<string, string> = {};
      for (const id of ids) {
        const u = db.urls[id];
        if (!u) continue;
        out[id] = variant === 'thumb' ? u.thumb : blobUrls[id] ?? u.display ?? u.thumb;
      }
      return out;
    },
    transport,
  };

  /** Preenche a família de exemplo com dois filhos e fotos desenhadas em várias datas. */
  async function seed(today = new Date()) {
    if (!db.session) db.session = { userId: 'demo-voce', email: 'voce@exemplo.com' };
    db.consent = true;
    db.name ||= 'Você';
    if (!db.family) db.family = { id: uid(), name: 'Família Souza', role: 'admin', driveConnected: true, driveEmail: db.session.email, ownerId: db.session.userId };
    db.family.driveConnected = true;
    const f = db.family;
    if (!db.children.length) {
      db.children.push({ id: uid(), familyId: f.id, name: 'Helena', birthDate: '2026-05-29', dueDate: '2026-06-05' });
      db.children.push({ id: uid(), familyId: f.id, name: 'Theo', birthDate: '2024-10-15', dueDate: null });
    }
    const [a, b] = db.children;
    if (!db.seeded) {
      db.seeded = true;
      const offsets = [1, 1, 2, 4, 4, 4, 7, 9, 12, 13, 15, 18, 21, 22, 26, 29, 31, 34, 38, 41, 47, 55, 62, 70, 85, 100, 118, 140, 165, 190, 215];
      offsets.forEach((o, i) => {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - o, 9 + (i % 9), (i * 7) % 60);
        const id = uid();
        const childIds = b ? (i % 5 === 0 ? [a.id, b.id] : i % 3 === 0 ? [b.id] : [a.id]) : [a.id];
        db.media.push({ id, familyId: f.id, kind: 'photo', status: 'ready', takenAt: d.toISOString(), takenAtSource: 'exif', childIds, width: 1600, height: 1600, uploaderId: db.session!.userId });
        db.urls[id] = { thumb: samplePhoto(i, 300), display: samplePhoto(i, 1200) };
      });
      const id = uid(); // ultrassom de 20 semanas
      db.media.push({ id, familyId: f.id, kind: 'photo', status: 'ready', takenAt: new Date(2026, 0, 16, 10).toISOString(), takenAtSource: 'manual', childIds: [a.id], uploaderId: db.session.userId });
      db.urls[id] = { thumb: samplePhoto(5, 300), display: samplePhoto(5, 1200) };
    }
    save();
    listeners.forEach((l) => l(db.session));
  }

  return Object.assign(api, { seed });
}

async function toDataUrl(uri: string): Promise<string> {
  if (uri.startsWith('data:')) return uri;
  try {
    const blob = await (await fetch(uri)).blob();
    return await new Promise((ok) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.readAsDataURL(blob);
    });
  } catch {
    return uri;
  }
}

