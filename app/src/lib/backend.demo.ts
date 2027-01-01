// Modo demonstração: tudo acontece neste aparelho, sem servidor. Serve para ver o app funcionando
// antes de criar as contas no Supabase, no Google e na Cloudflare.
import type { Backend, Session } from './backend';
import { AppError } from './backend';
import { prepareFile } from './prepare';
import { samplePhoto } from './samplePhotos';
import { ADMIN_PERMS, NEW_MEMBER_PERMS, type AppNotification, type Child, type Comment, type Family, type Invite, type Media, type Member, type PendingRequest, type Perms, type Variant } from './types';
import { PRESETS } from './social';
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
  others: Member[]; // outras pessoas da família (simuladas)
  invites: Invite[];
  likes: Record<string, string[]>; // mediaId -> userIds
  comments: Comment[];
  notes: AppNotification[];
  pending: PendingRequest[];
};

const KEY = 'aconchego-demo-v2';
const empty = (): Db => ({ session: null, consent: false, name: '', family: null, children: [], media: [], urls: {}, hashes: {}, others: [], invites: [], likes: {}, comments: [], notes: [], pending: [] });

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

export type DemoBackend = Backend & { seed(today?: Date): Promise<void>; simulateApproval(): Promise<void> };

const VO = 'demo-vo-lucia', TIA = 'demo-tia-bia', VOZE = 'demo-vo-ze';
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();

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
      db.family = { id: uid(), name, role: 'admin', driveConnected: false, ownerId: db.session!.userId, me: ADMIN_PERMS, prefs: { media: true, comments: true, likes: true } };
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
      const admin = db.family?.role !== 'family';
      return db.media.filter((m) => m.status !== 'uploading' && (m.status === 'ready' || admin || m.uploaderId === db.session?.userId));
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
      if (!db.session || !db.family) return [];
      const me: Member = { userId: db.session.userId, name: db.name || db.session.email, role: db.family.role, status: 'active', relation: null, requestedAt: ago(60 * 24 * 30), perms: db.family.me };
      const visible = db.family.role === 'family' ? db.others.filter((o) => o.status === 'active') : db.others.filter((o) => o.status !== 'removed');
      return [me, ...visible];
    },

    async createInvite(_f, label) {
      await wait(300);
      const token = Array.from({ length: 24 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 55)]).join('');
      const inv: Invite = { id: uid(), label: label.trim() || null, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(), uses: 0, maxUses: 10, revoked: false };
      db.invites.unshift(inv);
      save();
      return { id: inv.id, token, expiresAt: inv.expiresAt };
    },
    async invites() {
      return db.invites;
    },
    async revokeInvite(id) {
      const i = db.invites.find((x) => x.id === id);
      if (i) i.revoked = true;
      save();
    },
    async invitePreview(token) {
      await wait(300);
      if (token.length < 16) return { valid: false, reason: 'not_found' };
      return { valid: true, familyName: db.family?.name ?? 'Família Souza', invitedBy: 'Dani' };
    },
    async acceptInvite() {
      await wait(400);
      if (db.family) return 'active';
      db.pending = [{ familyId: 'demo-souza', familyName: 'Família Souza', requestedAt: new Date().toISOString() }];
      save();
      return 'pending';
    },
    async myPendingRequests() {
      return db.pending;
    },
    async cancelRequest() {
      db.pending = [];
      save();
    },
    async updateMember(_f, userId, patch) {
      await wait(250);
      const o = db.others.find((x) => x.userId === userId);
      if (!o || db.family?.role === 'family') throw new AppError('forbidden');
      if (patch.status === 'active' && o.status === 'pending') o.status = 'active';
      if (patch.status === 'removed') o.status = 'removed';
      if (patch.role) o.role = patch.role;
      if (patch.relation !== undefined) o.relation = patch.relation;
      for (const k of Object.keys(ADMIN_PERMS) as (keyof Perms)[]) if (patch[k] !== undefined) o.perms[k] = patch[k]!;
      save();
    },
    async rejectRequest(_f, userId) {
      db.others = db.others.filter((x) => !(x.userId === userId && x.status === 'pending'));
      save();
    },

    async social(mediaId) {
      const nameOf = (id: string) => (id === db.session?.userId ? db.name || 'Você' : db.others.find((o) => o.userId === id)?.name ?? 'Alguém da família');
      return {
        likes: (db.likes[mediaId] ?? []).map((userId) => ({ userId, name: nameOf(userId) })),
        comments: db.comments.filter((c) => c.mediaId === mediaId).map((c) => ({ ...c, authorName: nameOf(c.authorId) })),
      };
    },
    async socialCounts() {
      const out: Record<string, { likes: number; comments: number }> = {};
      for (const [m, l] of Object.entries(db.likes)) if (l.length) (out[m] ??= { likes: 0, comments: 0 }).likes = l.length;
      for (const c of db.comments) (out[c.mediaId] ??= { likes: 0, comments: 0 }).comments++;
      return out;
    },
    async setLike(_f, mediaId, liked) {
      const me = db.session!.userId;
      const l = (db.likes[mediaId] ??= []).filter((x) => x !== me);
      db.likes[mediaId] = liked ? [...l, me] : l;
      save();
    },
    async addComment(_f, mediaId, body) {
      if (!body.trim()) throw new AppError('check constraint');
      if (!db.family?.me.canComment) throw new AppError('forbidden');
      db.comments.push({ id: uid(), mediaId, authorId: db.session!.userId, authorName: '', body: body.trim().slice(0, 1000), createdAt: new Date().toISOString() });
      save();
    },
    async deleteComment(id) {
      const c = db.comments.find((x) => x.id === id);
      if (c && c.authorId !== db.session?.userId && db.family?.role === 'family') throw new AppError('forbidden');
      db.comments = db.comments.filter((x) => x.id !== id);
      save();
    },
    async reviewMedia(id, approve) {
      const m = db.media.find((x) => x.id === id);
      if (!m) return;
      if (approve) m.status = 'ready';
      else db.media = db.media.filter((x) => x.id !== id);
      save();
    },

    async notifications() {
      return db.notes;
    },
    async markNotificationsRead() {
      db.notes = db.notes.map((n) => ({ ...n, read: true }));
      save();
    },
    async setNotifyPrefs(_f, prefs) {
      if (db.family) db.family.prefs = prefs;
      save();
    },
    async registerPushToken() {
      /* demonstração: sem notificações no celular */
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
    if (!db.family) db.family = { id: uid(), name: 'Família Souza', role: 'admin', driveConnected: true, driveEmail: db.session.email, ownerId: db.session.userId, me: ADMIN_PERMS, prefs: { media: true, comments: true, likes: true } };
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
      seedPeople(today);
    }
    save();
    listeners.forEach((l) => l(db.session));
  }

  /** Pessoas, curtidas, comentários, pedido e avisos de exemplo. */
  function seedPeople(today: Date) {
    const f = db.family!;
    const enviar = PRESETS.find((p) => p.key === 'enviar')!.perms;
    db.others = [
      { userId: TIA, name: 'Tia Bia', role: 'coadmin', status: 'active', relation: 'Tia', requestedAt: ago(60 * 24 * 40), perms: { ...ADMIN_PERMS } },
      { userId: VO, name: 'Vó Lúcia', role: 'family', status: 'active', relation: 'Avó', requestedAt: ago(60 * 24 * 30), perms: { ...enviar } },
      { userId: VOZE, name: 'Vô Zé', role: 'family', status: 'pending', relation: null, requestedAt: ago(45), perms: { ...NEW_MEMBER_PERMS } },
    ];
    const ready = db.media.filter((m) => m.status === 'ready').sort((a, b) => b.takenAt.localeCompare(a.takenAt));
    const [m0, m1, m2] = ready;
    if (m0) {
      db.likes[m0.id] = [VO, TIA];
      db.comments.push({ id: uid(), mediaId: m0.id, authorId: VO, authorName: '', body: 'Que sorriso lindo! Saudade dessa fofura 💕', createdAt: ago(95) });
      db.comments.push({ id: uid(), mediaId: m0.id, authorId: TIA, authorName: '', body: 'Já está enorme!', createdAt: ago(80) });
    }
    if (m1) db.likes[m1.id] = [VO];
    if (m2) db.comments.push({ id: uid(), mediaId: m2.id, authorId: VO, authorName: '', body: 'Igualzinha à mãe quando era pequena.', createdAt: ago(60 * 26) });
    // duas fotos da Vó aguardando aprovação
    for (let i = 0; i < 2; i++) {
      const id = uid();
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 2, 16, 10 + i);
      db.media.push({ id, familyId: f.id, kind: 'photo', status: 'pending_approval', takenAt: d.toISOString(), takenAtSource: 'exif', childIds: [db.children[0].id], width: 1600, height: 1600, uploaderId: VO });
      db.urls[id] = { thumb: samplePhoto(7 + i, 300), display: samplePhoto(7 + i, 1200) };
    }
    const kid = db.children[0]?.name ?? null;
    db.notes = [
      { id: uid(), kind: 'join_request', count: 1, actorName: 'Vô Zé', mediaId: null, childNames: null, commentBody: null, createdAt: ago(45), read: false },
      { id: uid(), kind: 'media_pending', count: 2, actorName: 'Vó Lúcia', mediaId: null, childNames: kid, commentBody: null, createdAt: ago(70), read: false },
      { id: uid(), kind: 'comment', count: 1, actorName: 'Tia Bia', mediaId: m0?.id ?? null, childNames: kid, commentBody: 'Já está enorme!', createdAt: ago(80), read: false },
      { id: uid(), kind: 'like', count: 1, actorName: 'Vó Lúcia', mediaId: m0?.id ?? null, childNames: kid, commentBody: null, createdAt: ago(96), read: true },
    ];
  }

  /** Na demonstração, faz de conta que o administrador aprovou o pedido: entra como familiar. */
  async function simulateApproval() {
    db.pending = [];
    await seed();
    const f = db.family!;
    f.role = 'family';
    f.me = { ...NEW_MEMBER_PERMS };
    f.name = 'Família Souza';
    db.others = [
      { userId: 'demo-dani', name: 'Dani Souza', role: 'admin', status: 'active', relation: 'Mãe', requestedAt: ago(60 * 24 * 60), perms: { ...ADMIN_PERMS } },
      ...db.others.filter((o) => o.status === 'active'),
    ];
    db.media = db.media.filter((m) => m.status === 'ready').map((m) => ({ ...m, uploaderId: 'demo-dani' }));
    db.likes = Object.fromEntries(Object.entries(db.likes).map(([k, v]) => [k, v.map((u) => (u === db.session!.userId ? 'demo-dani' : u))]));
    db.notes = [{ id: uid(), kind: 'approved', count: 1, actorName: 'Dani Souza', mediaId: null, childNames: null, commentBody: null, createdAt: new Date().toISOString(), read: false }];
    save();
    listeners.forEach((l) => l(db.session));
  }

  return Object.assign(api, { seed, simulateApproval });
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

