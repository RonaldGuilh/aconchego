// Aconchego · "porteiro" das fotos.
// Nenhum arquivo do Drive é compartilhado: toda leitura e todo envio passam por aqui,
// e aqui sempre se pergunta ao banco (com o token da própria pessoa, sob RLS) se ela pode.
import { decrypt, encrypt, sign, verify } from './crypto';
import { dispatchPushes } from './push';

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  TOKEN_ENC_KEY: string; // 32 bytes em base64url
  SIGNING_SECRET: string;
  PUBLIC_URL: string; // endereço público deste worker, sem barra no fim
  APP_RETURN_PREFIXES: string; // ex.: "aconchego://,https://aconchego.pages.dev"
  EXPO_ACCESS_TOKEN?: string; // opcional: só se ligar "push security" na conta Expo
}

export const VARIANTS = ['original', 'display', 'thumb'] as const;
export type Variant = (typeof VARIANTS)[number];
const LINK_TTL_S = 5 * 60;
const GOOGLE_TOKEN = 'https://oauth2.googleapis.com/token';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-client',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...cors } });

// ------------------------------------------------------------------ Supabase
function bearer(req: Request): string {
  const h = req.headers.get('authorization') ?? '';
  const t = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!t) throw new HttpError(401, 'login necessário');
  return t;
}

async function sb(env: Env, path: string, init: RequestInit & { userJwt?: string } = {}) {
  const key = init.userJwt ? env.SUPABASE_ANON_KEY : env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(`${env.SUPABASE_URL}${path}`, {
    ...init,
    headers: {
      apikey: key,
      authorization: `Bearer ${init.userJwt ?? env.SUPABASE_SERVICE_ROLE_KEY}`,
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (res.status === 401) throw new HttpError(401, 'sessão expirada');
  if (!res.ok) {
    const body = await res.text();
    const forbidden = /forbidden|child_not_in_family|child_required|row-level security/.test(body);
    throw new HttpError(forbidden ? 403 : 502, forbidden ? 'sem permissão' : 'erro no banco');
  }
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

const rpc = (env: Env, fn: string, args: unknown, userJwt?: string) =>
  sb(env, `/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(args), userJwt });

async function userId(env: Env, jwt: string): Promise<string> {
  const u = await sb(env, '/auth/v1/user', { userJwt: jwt });
  if (!u?.id) throw new HttpError(401, 'sessão inválida');
  return u.id as string;
}

// ------------------------------------------------------------------ Google
const tokenCache = new Map<string, { token: string; exp: number }>();

async function familyDrive(env: Env, familyId: string) {
  const rows = await sb(env, `/rest/v1/family_drive?family_id=eq.${encodeURIComponent(familyId)}&select=folder_id,refresh_token_enc`);
  if (!rows?.length) throw new HttpError(409, 'o administrador ainda não conectou o Google Drive');
  return rows[0] as { folder_id: string; refresh_token_enc: string };
}

async function googleToken(env: Env, familyId: string): Promise<{ token: string; folder: string }> {
  const d = await familyDrive(env, familyId);
  const hit = tokenCache.get(familyId);
  if (hit && hit.exp > Date.now() + 60_000) return { token: hit.token, folder: d.folder_id };
  const refresh = await decrypt(d.refresh_token_enc, env.TOKEN_ENC_KEY);
  const res = await fetch(GOOGLE_TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new HttpError(502, 'o acesso ao Google Drive foi revogado; o administrador precisa conectar de novo');
  const t = (await res.json()) as { access_token: string; expires_in: number };
  tokenCache.set(familyId, { token: t.access_token, exp: Date.now() + t.expires_in * 1000 });
  return { token: t.access_token, folder: d.folder_id };
}

// ------------------------------------------------------------------ rotas
type MediaRow = {
  id: string;
  family_id: string;
  uploader_id: string;
  status: string;
  mime: string;
  drive_id_original: string | null;
  drive_id_display: string | null;
  drive_id_thumb: string | null;
};

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/heic': 'heic', 'image/png': 'png', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };

async function beginUpload(req: Request, env: Env) {
  const jwt = bearer(req);
  const b = (await req.json()) as {
    familyId: string; sha256: string; takenAt: string; source: 'exif' | 'file' | 'manual';
    kind: 'photo' | 'video'; mime: string; childIds: string[]; width?: number; height?: number; duration?: number;
    origin?: string; // versão web: o Drive só aceita o envio do navegador se a sessão nascer com a mesma origem
  };
  const r = (await rpc(env, 'begin_upload', {
    p_family: b.familyId, p_sha256: b.sha256, p_taken_at: b.takenAt, p_source: b.source, p_kind: b.kind,
    p_mime: b.mime, p_children: b.childIds, p_width: b.width ?? null, p_height: b.height ?? null, p_duration: b.duration ?? null,
  }, jwt)) as { duplicate: boolean; media_id: string };
  if (r.duplicate) return json({ duplicate: true, mediaId: r.media_id });

  const origin = b.origin && /^https:\/\/[\w.-]+(:\d+)?$/.test(b.origin) && allowedReturn(env, b.origin) ? b.origin : null;
  const { token, folder } = await googleToken(env, b.familyId);
  const sessions: Partial<Record<Variant, string>> = {};
  for (const v of VARIANTS) {
    const mime = v === 'original' ? b.mime : 'image/jpeg';
    const res = await fetch(`${DRIVE_UPLOAD}?uploadType=resumable&fields=id`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${token}`, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': mime,
        ...(origin ? { origin } : {}),
      },
      body: JSON.stringify({
        name: `${b.takenAt.slice(0, 10)}_${r.media_id}_${v}.${EXT[mime] ?? 'bin'}`,
        parents: [folder],
        appProperties: { aconchegoMedia: r.media_id, variant: v },
      }),
    });
    const loc = res.headers.get('location');
    if (!res.ok || !loc) throw new HttpError(502, 'o Google Drive não aceitou o envio');
    sessions[v] = loc;
  }
  return json({ duplicate: false, mediaId: r.media_id, sessions });
}

async function completeUpload(req: Request, env: Env, mediaId: string) {
  const jwt = bearer(req);
  const { files } = (await req.json()) as { files: Record<Variant, string> };
  // Sob RLS: só devolve a linha se a pessoa puder vê-la (é de quem enviou enquanto "uploading").
  const rows = (await sb(env, `/rest/v1/media?id=eq.${encodeURIComponent(mediaId)}&select=id,family_id,uploader_id,status`, { userJwt: jwt })) as MediaRow[];
  const m = rows?.[0];
  if (!m) throw new HttpError(404, 'foto não encontrada');
  if (m.uploader_id !== (await userId(env, jwt))) throw new HttpError(403, 'só quem enviou conclui o envio');
  if (m.status !== 'uploading') return json({ status: m.status });

  const { token, folder } = await googleToken(env, m.family_id);
  for (const v of VARIANTS) {
    const id = files?.[v];
    if (!id || !/^[\w-]+$/.test(id)) throw new HttpError(400, `arquivo ${v} ausente`);
    const res = await fetch(`${DRIVE}/files/${id}?fields=id,parents,appProperties`, { headers: { authorization: `Bearer ${token}` } });
    if (!res.ok) throw new HttpError(400, `arquivo ${v} não está no Drive da família`);
    const f = (await res.json()) as { parents?: string[]; appProperties?: Record<string, string> };
    if (!f.parents?.includes(folder) || f.appProperties?.aconchegoMedia !== mediaId || f.appProperties?.variant !== v) {
      throw new HttpError(400, `arquivo ${v} não pertence a esta foto`);
    }
  }
  await rpc(env, 'complete_upload', { p_media: mediaId, p_original: files.original, p_display: files.display, p_thumb: files.thumb });
  return json({ status: 'done' });
}

async function signLinks(req: Request, env: Env) {
  const jwt = bearer(req);
  const { ids, variant } = (await req.json()) as { ids: string[]; variant: Variant };
  if (!VARIANTS.includes(variant)) throw new HttpError(400, 'variante inválida');
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100 || ids.some((i) => !/^[0-9a-f-]{36}$/.test(i))) {
    throw new HttpError(400, 'lista de fotos inválida');
  }
  const uid = await userId(env, jwt);
  // RLS decide: o que não for da família da pessoa simplesmente não volta.
  const rows = (await sb(env, `/rest/v1/media?id=in.(${ids.join(',')})&select=id,family_id,drive_id_${variant}`, { userJwt: jwt })) as MediaRow[];
  const families = [...new Set(rows.map((r) => r.family_id))];
  const isWeb = req.headers.get('x-client') === 'web';
  for (const f of families) {
    if (variant === 'original' && !(await rpc(env, 'can', { f, perm: 'download' }, jwt))) throw new HttpError(403, 'sem permissão para baixar originais');
    if (isWeb && !(await rpc(env, 'can', { f, perm: 'screenshot' }, jwt))) throw new HttpError(403, 'use o app para ver as fotos');
  }
  const e = Math.floor(Date.now() / 1000) + LINK_TTL_S;
  const urls: Record<string, string> = {};
  for (const r of rows) {
    if (!(r as Record<string, unknown>)[`drive_id_${variant}`]) continue;
    urls[r.id] = `${env.PUBLIC_URL}/m/${await sign({ m: r.id, v: variant, u: uid, e }, env.SIGNING_SECRET)}`;
  }
  return json({ urls, expiresAt: e });
}

async function serveMedia(req: Request, env: Env, token: string) {
  const p = await verify<{ m: string; v: Variant; u: string; e: number }>(token, env.SIGNING_SECRET);
  if (!p || !VARIANTS.includes(p.v)) throw new HttpError(403, 'link inválido ou vencido');
  const rows = (await sb(env, `/rest/v1/media?id=eq.${p.m}&deleted_at=is.null&select=id,family_id,mime,drive_id_${p.v}`)) as MediaRow[];
  const m = rows?.[0];
  const driveId = m && (m as Record<string, unknown>)[`drive_id_${p.v}`];
  if (!m || !driveId) throw new HttpError(404, 'foto não encontrada');
  // A pessoa continua sendo membro ativo? (removidos perdem acesso mesmo com link ainda válido)
  const member = (await sb(env, `/rest/v1/family_members?family_id=eq.${m.family_id}&user_id=eq.${p.u}&status=eq.active&select=user_id`)) as unknown[];
  if (!member?.length) throw new HttpError(403, 'sem acesso');

  const { token: gt } = await googleToken(env, m.family_id);
  const range = req.headers.get('range');
  const res = await fetch(`${DRIVE}/files/${driveId}?alt=media`, {
    headers: { authorization: `Bearer ${gt}`, ...(range ? { range } : {}) },
  });
  if (!res.ok && res.status !== 206) throw new HttpError(502, 'não foi possível ler o arquivo no Drive');
  const h = new Headers(cors);
  for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges']) {
    const val = res.headers.get(k);
    if (val) h.set(k, val);
  }
  if (p.v === 'original') h.set('content-disposition', 'attachment');
  h.set('cache-control', 'private, max-age=300');
  return new Response(res.body, { status: res.status, headers: h });
}

function allowedReturn(env: Env, url: string) {
  return env.APP_RETURN_PREFIXES.split(',').map((s) => s.trim()).filter(Boolean).some((p) => url.startsWith(p));
}

async function driveConnectUrl(req: Request, env: Env) {
  const jwt = bearer(req);
  const { familyId, returnTo } = (await req.json()) as { familyId: string; returnTo: string };
  if (!allowedReturn(env, returnTo)) throw new HttpError(400, 'endereço de retorno não permitido');
  if (!(await rpc(env, 'is_admin', { f: familyId }, jwt))) throw new HttpError(403, 'só o administrador conecta o Drive');
  const state = await sign({ f: familyId, u: await userId(env, jwt), r: returnTo, e: Math.floor(Date.now() / 1000) + 600 }, env.SIGNING_SECRET);
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: `${env.PUBLIC_URL}/drive/callback`,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/drive.file',
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` });
}

async function driveCallback(req: Request, env: Env) {
  const u = new URL(req.url);
  const st = await verify<{ f: string; u: string; r: string; e: number }>(u.searchParams.get('state') ?? '', env.SIGNING_SECRET);
  if (!st) throw new HttpError(400, 'pedido de conexão inválido ou vencido');
  const back = (ok: boolean) => Response.redirect(`${st.r}${st.r.includes('?') ? '&' : '?'}drive=${ok ? 'ok' : 'erro'}`, 302);
  const code = u.searchParams.get('code');
  if (!code) return back(false);
  const res = await fetch(GOOGLE_TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: `${env.PUBLIC_URL}/drive/callback`, grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) return back(false);
  const t = (await res.json()) as { access_token: string; refresh_token?: string };
  if (!t.refresh_token) return back(false);
  const folderRes = await fetch(`${DRIVE}/files?fields=id`, {
    method: 'POST',
    headers: { authorization: `Bearer ${t.access_token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Aconchego', mimeType: 'application/vnd.google-apps.folder', description: 'Fotos e vídeos do app Aconchego. Não mova nem apague arquivos daqui.' }),
  });
  if (!folderRes.ok) return back(false);
  const folder = (await folderRes.json()) as { id: string };
  let email: string | null = null;
  const about = await fetch(`${DRIVE}/about?fields=user(emailAddress)`, { headers: { authorization: `Bearer ${t.access_token}` } });
  if (about.ok) email = ((await about.json()) as { user?: { emailAddress?: string } }).user?.emailAddress ?? null;
  await sb(env, '/rest/v1/family_drive', {
    method: 'POST',
    headers: { prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({
      family_id: st.f, folder_id: folder.id, google_email: email, connected_by: st.u,
      refresh_token_enc: await encrypt(t.refresh_token, env.TOKEN_ENC_KEY),
    }),
  });
  tokenCache.delete(st.f);
  return back(true);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const { pathname } = new URL(req.url);
    try {
      if (req.method === 'GET' && pathname === '/health') return json({ ok: true });
      if (req.method === 'POST' && pathname === '/uploads') return await beginUpload(req, env);
      let m = pathname.match(/^\/uploads\/([0-9a-f-]{36})\/complete$/);
      if (req.method === 'POST' && m) return await completeUpload(req, env, m[1]);
      if (req.method === 'POST' && pathname === '/media/sign') return await signLinks(req, env);
      m = pathname.match(/^\/m\/([\w.-]+)$/);
      if (req.method === 'GET' && m) return await serveMedia(req, env, m[1]);
      if (req.method === 'POST' && pathname === '/drive/connect-url') return await driveConnectUrl(req, env);
      if (req.method === 'GET' && pathname === '/drive/callback') return await driveCallback(req, env);
      return json({ error: 'não encontrado' }, 404);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'erro inesperado' }, 500);
    }
  },
  // a cada minuto: manda para o celular os avisos novos (fotos, comentários, curtidas, pedidos)
  async scheduled(_ev: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    ctx.waitUntil(dispatchPushes((fn, args) => rpc(env, fn, args), env.EXPO_ACCESS_TOKEN).catch((e) => console.error('push', e)));
  },
};

export const _test = { tokenCache };
