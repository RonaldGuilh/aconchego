import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { AppError, type Backend, type Session } from './backend';
import { config } from './config';
import { prepareFile } from './prepare';
import { putFile } from './send';
import type { AppNotification, Child, Family, Invite, Media, Member, Perms, Role, Variant } from './types';
import { PermanentError, type Transport } from './uploadQueue';

type MemberRow = {
  user_id: string; role: Role; status: Member['status']; relation: string | null; requested_at: string;
  can_upload: boolean; upload_needs_approval: boolean; can_download: boolean; can_share: boolean; can_screenshot: boolean; can_comment: boolean; watermark: boolean;
  notify_media?: boolean; notify_comments?: boolean; notify_likes?: boolean;
};
const MEMBER_COLS = 'user_id, role, status, relation, requested_at, can_upload, upload_needs_approval, can_download, can_share, can_screenshot, can_comment, watermark';
const toPerms = (r: MemberRow): Perms => ({
  canUpload: r.can_upload, uploadNeedsApproval: r.upload_needs_approval, canDownload: r.can_download, canShare: r.can_share,
  canScreenshot: r.can_screenshot, canComment: r.can_comment, watermark: r.watermark,
});
const PERM_COLS: Record<keyof Perms, string> = {
  canUpload: 'can_upload', uploadNeedsApproval: 'upload_needs_approval', canDownload: 'can_download', canShare: 'can_share',
  canScreenshot: 'can_screenshot', canComment: 'can_comment', watermark: 'watermark',
};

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
      const rows = check(await sb.from('family_members').select(`${MEMBER_COLS}, notify_media, notify_comments, notify_likes, families(id, name)`).eq('user_id', s.userId).eq('status', 'active').limit(1)) as unknown as (MemberRow & { families: { id: string; name: string } | null })[];
      const r = rows?.[0];
      if (!r?.families) return null;
      const connected = check(await sb.rpc('family_drive_connected', { f: r.families.id })) as boolean;
      return {
        id: r.families.id, name: r.families.name, role: r.role, driveConnected: connected, me: toPerms(r),
        prefs: { media: r.notify_media ?? true, comments: r.notify_comments ?? true, likes: r.notify_likes ?? true },
      } satisfies Family;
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
      const rows = check(await sb.from('family_members').select(MEMBER_COLS).eq('family_id', familyId).neq('status', 'removed')) as unknown as MemberRow[];
      const ids = (rows ?? []).map((r) => r.user_id);
      const names = ids.length ? (check(await sb.from('profiles').select('id, name').in('id', ids)) as { id: string; name: string }[]) : [];
      const nameOf = new Map(names.map((p) => [p.id, p.name]));
      return (rows ?? []).map((r) => ({
        userId: r.user_id, role: r.role, status: r.status, relation: r.relation, requestedAt: r.requested_at, perms: toPerms(r),
        name: nameOf.get(r.user_id) || 'Sem nome',
      }));
    },

    async createInvite(familyId, label) {
      const r = check(await sb.rpc('create_invite', { p_family: familyId, p_label: label })) as { id: string; token: string; expires_at: string };
      return { id: r.id, token: r.token, expiresAt: r.expires_at };
    },
    async invites(familyId) {
      const rows = check(await sb.from('invites').select('id, label, created_at, expires_at, uses, max_uses, revoked_at').eq('family_id', familyId).order('created_at', { ascending: false }).limit(50));
      return (rows ?? []).map((i) => ({ id: i.id, label: i.label, createdAt: i.created_at, expiresAt: i.expires_at, uses: i.uses, maxUses: i.max_uses, revoked: !!i.revoked_at }) satisfies Invite);
    },
    async revokeInvite(id) {
      check(await sb.rpc('revoke_invite', { p_invite: id }));
    },
    async invitePreview(token) {
      const r = check(await sb.rpc('invite_preview', { p_token: token })) as { valid: boolean; reason?: string; family_name?: string; invited_by?: string };
      return r.valid ? { valid: true, familyName: r.family_name!, invitedBy: r.invited_by! } : { valid: false, reason: (r.reason ?? 'not_found') as 'not_found' };
    },
    async acceptInvite(token) {
      return (check(await sb.rpc('accept_invite', { p_token: token })) as { status: 'pending' | 'active' }).status;
    },
    async myPendingRequests() {
      const rows = check(await sb.rpc('my_pending_requests')) as { family_id: string; family_name: string; requested_at: string }[];
      return (rows ?? []).map((r) => ({ familyId: r.family_id, familyName: r.family_name, requestedAt: r.requested_at }));
    },
    async cancelRequest(familyId) {
      check(await sb.rpc('cancel_my_request', { p_family: familyId }));
    },
    async updateMember(familyId, userId, patch) {
      const p: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue;
        p[PERM_COLS[k as keyof Perms] ?? k] = v;
      }
      check(await sb.rpc('update_member', { p_family: familyId, p_user: userId, p }));
    },
    async rejectRequest(familyId, userId) {
      check(await sb.rpc('reject_request', { p_family: familyId, p_user: userId }));
    },

    async social(mediaId) {
      const [likes, comments] = await Promise.all([
        sb.from('media_likes').select('user_id, created_at').eq('media_id', mediaId).order('created_at'),
        sb.from('comments').select('id, media_id, author_id, body, created_at').eq('media_id', mediaId).is('deleted_at', null).order('created_at'),
      ]);
      const L = check(likes) ?? [], C = check(comments) ?? [];
      const ids = [...new Set([...L.map((l) => l.user_id), ...C.map((c) => c.author_id)])];
      const names = ids.length ? (check(await sb.from('profiles').select('id, name').in('id', ids)) as { id: string; name: string }[]) : [];
      const nameOf = new Map(names.map((p) => [p.id, p.name || 'Alguém da família']));
      return {
        likes: L.map((l) => ({ userId: l.user_id, name: nameOf.get(l.user_id) ?? 'Alguém da família' })),
        comments: C.map((c) => ({ id: c.id, mediaId: c.media_id, authorId: c.author_id, authorName: nameOf.get(c.author_id) ?? 'Alguém da família', body: c.body, createdAt: c.created_at })),
      };
    },
    async socialCounts(familyId) {
      const [likes, comments] = await Promise.all([
        sb.from('media_likes').select('media_id').eq('family_id', familyId).limit(20000),
        sb.from('comments').select('media_id').eq('family_id', familyId).is('deleted_at', null).limit(20000),
      ]);
      const out: Record<string, { likes: number; comments: number }> = {};
      for (const l of check(likes) ?? []) (out[l.media_id] ??= { likes: 0, comments: 0 }).likes++;
      for (const c of check(comments) ?? []) (out[c.media_id] ??= { likes: 0, comments: 0 }).comments++;
      return out;
    },
    async setLike(familyId, mediaId, liked) {
      const s = await this.getSession();
      if (!s) throw new AppError('Entre primeiro.');
      if (liked) {
        const r = await sb.from('media_likes').insert({ family_id: familyId, media_id: mediaId, user_id: s.userId });
        if (r.error && !/duplicate/.test(r.error.message)) throw new AppError(r.error.message);
      } else check(await sb.from('media_likes').delete().eq('media_id', mediaId).eq('user_id', s.userId));
    },
    async addComment(familyId, mediaId, body) {
      const s = await this.getSession();
      if (!s) throw new AppError('Entre primeiro.');
      check(await sb.from('comments').insert({ family_id: familyId, media_id: mediaId, author_id: s.userId, body: body.trim() }));
    },
    async deleteComment(id) {
      check(await sb.rpc('delete_comment', { p_comment: id }));
    },
    async reviewMedia(mediaId, approve) {
      check(await sb.rpc('review_media', { p_media: mediaId, p_approve: approve }));
    },

    async notifications(familyId) {
      const rows = check(await sb.from('notifications').select('id, kind, count, actor_id, media_id, comment_id, created_at, read_at').eq('family_id', familyId).order('created_at', { ascending: false }).limit(60));
      const list = rows ?? [];
      const actors = [...new Set(list.map((n) => n.actor_id).filter(Boolean))] as string[];
      const commentIds = list.map((n) => n.comment_id).filter(Boolean) as string[];
      const mediaIds = [...new Set(list.map((n) => n.media_id).filter(Boolean))] as string[];
      const [names, comments, links] = await Promise.all([
        actors.length ? sb.from('profiles').select('id, name').in('id', actors) : Promise.resolve({ data: [], error: null }),
        commentIds.length ? sb.from('comments').select('id, body').in('id', commentIds) : Promise.resolve({ data: [], error: null }),
        mediaIds.length ? sb.from('media_children').select('media_id, children(name)').in('media_id', mediaIds) : Promise.resolve({ data: [], error: null }),
      ]);
      const nameOf = new Map((check(names) as { id: string; name: string }[]).map((p) => [p.id, p.name]));
      const bodyOf = new Map((check(comments) as { id: string; body: string }[]).map((c) => [c.id, c.body]));
      const kidsOf = new Map<string, string[]>();
      for (const l of check(links) as unknown as { media_id: string; children: { name: string } | null }[]) {
        if (l.children) kidsOf.set(l.media_id, [...(kidsOf.get(l.media_id) ?? []), l.children.name]);
      }
      return list.map((n) => ({
        id: n.id, kind: n.kind, count: n.count, mediaId: n.media_id, createdAt: n.created_at, read: !!n.read_at,
        actorName: (n.actor_id && nameOf.get(n.actor_id)) || 'Alguém da família',
        commentBody: n.comment_id ? bodyOf.get(n.comment_id) ?? null : null,
        childNames: n.media_id ? (kidsOf.get(n.media_id) ?? []).sort().join(' e ') || null : null,
      }) satisfies AppNotification);
    },
    async markNotificationsRead(familyId) {
      check(await sb.rpc('mark_notifications_read', { p_family: familyId }));
    },
    async setNotifyPrefs(familyId, p) {
      check(await sb.rpc('set_my_notification_prefs', { p_family: familyId, p_media: p.media, p_comments: p.comments, p_likes: p.likes }));
    },
    async registerPushToken(token, platform) {
      check(await sb.rpc('register_push_token', { p_token: token, p_platform: platform }));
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
