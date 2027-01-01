import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { AppError, type Backend, type Session } from './backend';
import { config } from './config';
import { prepareFile } from './prepare';
import { putFile } from './send';
import type { Child, Family, Media, Member, Role, Variant } from './types';
import { PermanentError, type Transport } from './uploadQueue';

export function createSupabaseBackend(): Backend {
  const sb = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  });

  const toSession = (s: { user: { id: string; email?: string } } | null): Session | null => (s ? { userId: s.user.id, email: s.user.email ?? '' } : null);

  async function jwt() {
    const { data } = await sb.auth.getSession();
    if (!data.session) throw new AppError('Sua sessão terminou. Entre de novo.');
    return data.session.access_token;
  }

  async function worker<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${config.workerUrl}${path}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${await jwt()}`, 'content-type': 'application/json', 'x-client': Platform.OS === 'web' ? 'web' : 'app' },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) {
      const msg = data.error ?? `erro ${res.status}`;
      throw res.status === 403 || res.status === 409 || res.status === 400 ? new PermanentError(msg) : new Error(msg);
    }
    return data;
  }

  const check = <T>(r: { data: T; error: { message: string } | null }) => {
    if (r.error) throw new AppError(r.error.message);
    return r.data;
  };

  const transport: Transport = {
    prepare: prepareFile,
    async begin(item, p) {
      return worker('/uploads', {
        familyId: item.familyId, sha256: p.sha256, takenAt: p.takenAt, source: p.takenAtSource, kind: p.kind, mime: p.mime,
        childIds: item.childIds, width: p.width, height: p.height,
        origin: Platform.OS === 'web' ? window.location.origin : undefined,
      });
    },
    send: putFile,
    async status(session, size) {
      const res = await fetch(session, { method: 'PUT', headers: { 'Content-Range': `bytes */${size}` } });
      if (res.status === 200 || res.status === 201) return { done: true, fileId: ((await res.json()) as { id: string }).id };
      if (res.status === 308) {
        const r = res.headers.get('range')?.match(/bytes=0-(\d+)/);
        return { done: false, received: r ? +r[1] + 1 : 0 };
      }
      return { expired: true };
    },
    async complete(mediaId, files) {
      await worker(`/uploads/${mediaId}/complete`, { files });
    },
  };

  return {
    demo: false,
    async getSession() {
      return toSession((await sb.auth.getSession()).data.session);
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => cb(toSession(s)));
      return () => data.subscription.unsubscribe();
    },
    async sendCode(email) {
      check(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }));
    },
    async verifyCode(email, code) {
      check(await sb.auth.verifyOtp({ email, token: code, type: 'email' }));
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async hasConsent() {
      const rows = check(await sb.from('consents').select('version').eq('version', config.consentVersion));
      return (rows?.length ?? 0) > 0;
    },
    async acceptConsent(name) {
      const s = await this.getSession();
      if (!s) throw new AppError('Entre primeiro.');
      check(await sb.from('profiles').upsert({ id: s.userId, name }));
      check(await sb.from('consents').insert({ user_id: s.userId, version: config.consentVersion }));
    },
    async myFamily() {
      const s = await this.getSession();
      if (!s) return null;
      const rows = check(await sb.from('family_members').select('role, families(id, name)').eq('user_id', s.userId).eq('status', 'active').limit(1)) as unknown as { role: Role; families: { id: string; name: string } | null }[];
      const r = rows?.[0];
      if (!r?.families) return null;
      const connected = check(await sb.rpc('family_drive_connected', { f: r.families.id })) as boolean;
      return { id: r.families.id, name: r.families.name, role: r.role, driveConnected: connected } satisfies Family;
    },
    async createFamily(name) {
      return check(await sb.rpc('create_family', { p_name: name })) as string;
    },
    async children(familyId) {
      const rows = check(await sb.from('children').select('id, family_id, name, birth_date, due_date').eq('family_id', familyId).order('created_at'));
      return (rows ?? []).map((c) => ({ id: c.id, familyId: c.family_id, name: c.name, birthDate: c.birth_date, dueDate: c.due_date }) satisfies Child);
    },
    async addChild(familyId, c) {
      check(await sb.from('children').insert({ family_id: familyId, name: c.name, birth_date: c.birthDate, due_date: c.dueDate }));
    },
    async media(familyId) {
      const rows = check(await sb.from('media')
        .select('id, family_id, kind, status, taken_at, taken_at_source, width, height, uploader_id, media_children(child_id)')
        .eq('family_id', familyId).neq('status', 'uploading').order('taken_at', { ascending: false }).limit(2000));
      return (rows ?? []).map((m) => ({
        id: m.id, familyId: m.family_id, kind: m.kind, status: m.status, takenAt: m.taken_at, takenAtSource: m.taken_at_source,
        width: m.width, height: m.height, uploaderId: m.uploader_id,
        childIds: ((m.media_children ?? []) as { child_id: string }[]).map((x) => x.child_id),
      }) satisfies Media);
    },
    async setTakenAt(mediaId, iso) {
      check(await sb.rpc('set_taken_at', { p_media: mediaId, p_taken_at: iso }));
    },
    async setChildren(mediaId, childIds) {
      check(await sb.rpc('set_media_children', { p_media: mediaId, p_children: childIds }));
    },
    async deleteMedia(mediaId) {
      check(await sb.rpc('delete_media', { p_media: mediaId }));
    },
    async members(familyId) {
      const rows = check(await sb.from('family_members').select('user_id, role, status, profiles(name)').eq('family_id', familyId)) as unknown as { user_id: string; role: Role; status: Member['status']; profiles: { name: string } | null }[];
      return (rows ?? []).map((r) => ({ userId: r.user_id, role: r.role, status: r.status, name: r.profiles?.name || 'Sem nome' }));
    },
    async driveConnectUrl(familyId, returnTo) {
      return (await worker<{ url: string }>('/drive/connect-url', { familyId, returnTo })).url;
    },
    async signUrls(ids, variant: Variant) {
      if (!ids.length) return {};
      return (await worker<{ urls: Record<string, string> }>('/media/sign', { ids, variant })).urls;
    },
    transport,
  };
}
