import { beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { _test, type Env } from '../src/index';
import { b64url, decrypt, encrypt, sign } from '../src/crypto';

// ------------------------------------------------------------------ mundo falso
// Duas famílias. Supabase falso imita a RLS: com token de usuário só devolve linhas da família dele.
const U = { ana: 'aaaaaaaa-0000-0000-0000-000000000001', vo: 'aaaaaaaa-0000-0000-0000-000000000002', bruno: 'bbbbbbbb-0000-0000-0000-000000000001' };
const F = { A: 'fa000000-0000-0000-0000-00000000000a', B: 'fb000000-0000-0000-0000-00000000000b' };
const JWT: Record<string, string> = { 'jwt-ana': U.ana, 'jwt-vo': U.vo, 'jwt-bruno': U.bruno };
const M = { a1: '11111111-0000-0000-0000-000000000001', b1: '22222222-0000-0000-0000-000000000001' };

const key32 = b64url(new Uint8Array(32).fill(7));
const env: Env = {
  SUPABASE_URL: 'https://db.test', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service',
  GOOGLE_CLIENT_ID: 'cid', GOOGLE_CLIENT_SECRET: 'csecret', TOKEN_ENC_KEY: key32, SIGNING_SECRET: 'segredo-de-teste',
  PUBLIC_URL: 'https://fotos.test', APP_RETURN_PREFIXES: 'aconchego://,https://app.test',
};

type Member = { family_id: string; user_id: string; role: string; status: string; can_upload: boolean; can_download: boolean; can_screenshot: boolean };
let members: Member[];
let media: Record<string, any>[];
let drive: Record<string, { parents: string[]; appProperties: Record<string, string>; bytes: Uint8Array }>;
let driveRows: Record<string, any>[];
let completed: any[];
let sessionN: number;

function memberOf(uid: string) {
  return members.filter((m) => m.user_id === uid && m.status === 'active');
}
function can(uid: string, f: string, perm: string) {
  const m = memberOf(uid).find((x) => x.family_id === f);
  if (!m) return false;
  if (m.role !== 'family') return true;
  return perm === 'upload' ? m.can_upload : perm === 'download' ? m.can_download : perm === 'screenshot' ? m.can_screenshot : false;
}
const J = (d: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json', ...headers } });

async function fakeFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(String(input));
  const h = new Headers(init.headers);
  const auth = (h.get('authorization') ?? '').replace('Bearer ', '');
  const body = typeof init.body === 'string' ? init.body : init.body instanceof URLSearchParams ? init.body.toString() : '';

  if (url.host === 'db.test') {
    const service = auth === 'service';
    const uid = JWT[auth];
    if (!service && !uid) return J({ message: 'JWT' }, 401);
    const p = url.pathname;
    if (p === '/auth/v1/user') return J({ id: uid });
    if (p === '/rest/v1/rpc/can') { const a = JSON.parse(body); return J(can(uid, a.f, a.perm)); }
    if (p === '/rest/v1/rpc/is_admin') { const a = JSON.parse(body); return J(memberOf(uid).some((m) => m.family_id === a.f && m.role !== 'family')); }
    if (p === '/rest/v1/rpc/begin_upload') {
      const a = JSON.parse(body);
      if (!can(uid, a.p_family, 'upload')) return J({ message: 'forbidden' }, 400);
      const dup = media.find((m) => m.family_id === a.p_family && m.sha256 === a.p_sha256);
      if (dup) return J({ duplicate: true, media_id: dup.id });
      const id = '33333333-0000-0000-0000-00000000000' + media.length;
      media.push({ id, family_id: a.p_family, uploader_id: uid, status: 'uploading', sha256: a.p_sha256, mime: a.p_mime });
      return J({ duplicate: false, media_id: id });
    }
    if (p === '/rest/v1/rpc/complete_upload') {
      if (!service) return J({ message: 'permission denied' }, 401);
      completed.push(JSON.parse(body));
      return new Response(null, { status: 204 });
    }
    if (p === '/rest/v1/media') {
      const idq = url.searchParams.get('id')!;
      const ids = idq.startsWith('in.(') ? idq.slice(4, -1).split(',') : [idq.slice(3)];
      let rows = media.filter((m) => ids.includes(m.id) && !m.deleted_at);
      if (!service) rows = rows.filter((m) => memberOf(uid).some((x) => x.family_id === m.family_id) && (m.status === 'ready' || m.uploader_id === uid));
      return J(rows);
    }
    if (p === '/rest/v1/family_members') {
      if (!service) return J([], 200);
      const f = url.searchParams.get('family_id')!.slice(3), u = url.searchParams.get('user_id')!.slice(3);
      return J(members.filter((m) => m.family_id === f && m.user_id === u && m.status === 'active'));
    }
    if (p === '/rest/v1/family_drive') {
      if (!service) return J({ message: 'permission denied for table family_drive' }, 403);
      if (init.method === 'POST') { driveRows.push(JSON.parse(body)); return new Response('', { status: 201 }); }
      const f = url.searchParams.get('family_id')!.slice(3);
      return J(driveRows.filter((r) => r.family_id === f));
    }
    return J({ message: 'rota falsa desconhecida ' + p }, 500);
  }

  if (url.host === 'oauth2.googleapis.com') {
    const q = new URLSearchParams(body);
    if (q.get('grant_type') === 'refresh_token') return J({ access_token: 'gtok-' + q.get('refresh_token'), expires_in: 3600 });
    if (q.get('code') === 'bom') return J({ access_token: 'gtok-novo', refresh_token: 'refresh-novo' });
    return J({ error: 'invalid_grant' }, 400);
  }

  if (url.host === 'www.googleapis.com') {
    if (url.pathname === '/upload/drive/v3/files') {
      const meta = JSON.parse(body);
      return new Response('', { status: 200, headers: { location: `https://upload.test/s/${++sessionN}?parents=${meta.parents[0]}&m=${meta.appProperties.aconchegoMedia}&v=${meta.appProperties.variant}` } });
    }
    if (url.pathname === '/drive/v3/files' && init.method === 'POST') return J({ id: 'pasta-nova' });
    if (url.pathname === '/drive/v3/about') return J({ user: { emailAddress: 'ana@gmail.test' } });
    const fm = url.pathname.match(/^\/drive\/v3\/files\/([\w-]+)$/);
    if (fm) {
      const f = drive[fm[1]];
      if (!f || !auth.startsWith('gtok-')) return J({}, 404);
      if (url.searchParams.get('alt') === 'media') {
        const r = h.get('range')?.match(/bytes=(\d+)-(\d+)/);
        if (r) {
          const part = f.bytes.slice(+r[1], +r[2] + 1);
          return new Response(part, { status: 206, headers: { 'content-type': 'image/jpeg', 'content-range': `bytes ${r[1]}-${r[2]}/${f.bytes.length}` } });
        }
        return new Response(f.bytes, { status: 200, headers: { 'content-type': 'image/jpeg', 'content-length': String(f.bytes.length) } });
      }
      return J({ id: fm[1], parents: f.parents, appProperties: f.appProperties });
    }
  }
  return J({ message: 'host falso desconhecido ' + url.host }, 500);
}

const call = (method: string, path: string, opts: { jwt?: string; body?: unknown; headers?: Record<string, string> } = {}) =>
  worker.fetch(new Request(`https://fotos.test${path}`, {
    method,
    headers: { ...(opts.jwt ? { authorization: `Bearer ${opts.jwt}` } : {}), 'content-type': 'application/json', ...(opts.headers ?? {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  }), env);

beforeEach(async () => {
  members = [
    { family_id: F.A, user_id: U.ana, role: 'admin', status: 'active', can_upload: true, can_download: true, can_screenshot: true },
    { family_id: F.A, user_id: U.vo, role: 'family', status: 'active', can_upload: false, can_download: false, can_screenshot: false },
    { family_id: F.B, user_id: U.bruno, role: 'admin', status: 'active', can_upload: true, can_download: true, can_screenshot: true },
  ];
  media = [
    { id: M.a1, family_id: F.A, uploader_id: U.ana, status: 'ready', sha256: 'a'.repeat(64), mime: 'image/jpeg', drive_id_original: 'dA1o', drive_id_display: 'dA1d', drive_id_thumb: 'dA1t' },
    { id: M.b1, family_id: F.B, uploader_id: U.bruno, status: 'ready', sha256: 'b'.repeat(64), mime: 'image/jpeg', drive_id_original: 'dB1o', drive_id_display: 'dB1d', drive_id_thumb: 'dB1t' },
  ];
  const bytes = new Uint8Array(1000).map((_, i) => i % 256);
  drive = {
    dA1o: { parents: ['pastaA'], appProperties: {}, bytes }, dA1d: { parents: ['pastaA'], appProperties: {}, bytes }, dA1t: { parents: ['pastaA'], appProperties: {}, bytes },
    dB1d: { parents: ['pastaB'], appProperties: {}, bytes },
  };
  driveRows = [
    { family_id: F.A, folder_id: 'pastaA', refresh_token_enc: await encrypt('refreshA', key32) },
    { family_id: F.B, folder_id: 'pastaB', refresh_token_enc: await encrypt('refreshB', key32) },
  ];
  completed = [];
  sessionN = 0;
  _test.tokenCache.clear();
  vi.stubGlobal('fetch', vi.fn(fakeFetch));
});

// ------------------------------------------------------------------ testes
describe('isolamento entre famílias no servidor de fotos', () => {
  it('Bruno (família B) não recebe link de foto da família A', async () => {
    const r = await call('POST', '/media/sign', { jwt: 'jwt-bruno', body: { ids: [M.a1, M.b1], variant: 'display' } });
    const d = await r.json() as any;
    expect(r.status).toBe(200);
    expect(Object.keys(d.urls)).toEqual([M.b1]);
  });

  it('link assinado para a família B não abre foto da A, mesmo trocando o ID', async () => {
    const r = await call('POST', '/media/sign', { jwt: 'jwt-bruno', body: { ids: [M.b1], variant: 'display' } });
    const url = ((await r.json()) as any).urls[M.b1] as string;
    const [body, sig] = url.split('/m/')[1].split('.');
    const forged = b64url(new TextEncoder().encode(atob(body.replace(/-/g, '+').replace(/_/g, '/')).replace(M.b1, M.a1)));
    const res = await call('GET', `/m/${forged}.${sig}`);
    expect(res.status).toBe(403);
  });

  it('Bruno não conclui envio de foto da família A', async () => {
    media.push({ id: '44444444-0000-0000-0000-000000000001', family_id: F.A, uploader_id: U.ana, status: 'uploading', sha256: 'c'.repeat(64) });
    const r = await call('POST', '/uploads/44444444-0000-0000-0000-000000000001/complete', { jwt: 'jwt-bruno', body: { files: { original: 'x', display: 'y', thumb: 'z' } } });
    expect(r.status).toBe(404);
    expect(completed).toHaveLength(0);
  });

  it('Bruno não reserva envio na família A', async () => {
    const r = await call('POST', '/uploads', { jwt: 'jwt-bruno', body: { familyId: F.A, sha256: 'd'.repeat(64), takenAt: '2026-12-01T10:00:00Z', source: 'exif', kind: 'photo', mime: 'image/jpeg', childIds: ['x'] } });
    expect(r.status).toBe(403);
  });

  it('arquivo do Drive de outra família não é aceito na conclusão do envio', async () => {
    const begin = await call('POST', '/uploads', { jwt: 'jwt-ana', body: { familyId: F.A, sha256: 'e'.repeat(64), takenAt: '2026-12-01T10:00:00Z', source: 'exif', kind: 'photo', mime: 'image/jpeg', childIds: ['h'] } });
    const { mediaId } = (await begin.json()) as any;
    drive.o = { parents: ['pastaA'], appProperties: { aconchegoMedia: mediaId, variant: 'original' }, bytes: new Uint8Array() };
    drive.d = { parents: ['pastaA'], appProperties: { aconchegoMedia: mediaId, variant: 'display' }, bytes: new Uint8Array() };
    const r = await call('POST', `/uploads/${mediaId}/complete`, { jwt: 'jwt-ana', body: { files: { original: 'o', display: 'd', thumb: 'dB1d' } } });
    expect(r.status).toBe(400);
    expect(completed).toHaveLength(0);
  });

  it('sem login, nada funciona', async () => {
    expect((await call('POST', '/media/sign', { body: { ids: [M.a1], variant: 'thumb' } })).status).toBe(401);
    expect((await call('POST', '/uploads', { body: {} })).status).toBe(401);
  });
});

describe('links temporários', () => {
  it('membro recebe link, e o link entrega o arquivo em pedaços (vídeo pula para qualquer ponto)', async () => {
    const r = await call('POST', '/media/sign', { jwt: 'jwt-vo', body: { ids: [M.a1], variant: 'display' } });
    const url = ((await r.json()) as any).urls[M.a1] as string;
    const res = await worker.fetch(new Request(url, { headers: { range: 'bytes=10-19' } }), env);
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 10-19/1000');
    expect(res.headers.get('cache-control')).toContain('private');
    expect(new Uint8Array(await res.arrayBuffer())[0]).toBe(10);
  });

  it('link vencido é recusado', async () => {
    const t = await sign({ m: M.a1, v: 'display', u: U.ana, e: Math.floor(Date.now() / 1000) - 1 }, env.SIGNING_SECRET);
    expect((await call('GET', `/m/${t}`)).status).toBe(403);
  });

  it('link assinado com outro segredo é recusado', async () => {
    const t = await sign({ m: M.a1, v: 'display', u: U.ana, e: Math.floor(Date.now() / 1000) + 60 }, 'outro');
    expect((await call('GET', `/m/${t}`)).status).toBe(403);
  });

  it('pessoa removida da família perde acesso mesmo com link ainda válido', async () => {
    const r = await call('POST', '/media/sign', { jwt: 'jwt-vo', body: { ids: [M.a1], variant: 'thumb' } });
    const url = ((await r.json()) as any).urls[M.a1] as string;
    members[1].status = 'removed';
    expect((await worker.fetch(new Request(url), env)).status).toBe(403);
  });

  it('foto apagada deixa de abrir', async () => {
    const r = await call('POST', '/media/sign', { jwt: 'jwt-ana', body: { ids: [M.a1], variant: 'thumb' } });
    const url = ((await r.json()) as any).urls[M.a1] as string;
    media[0].deleted_at = '2027-01-01';
    expect((await worker.fetch(new Request(url), env)).status).toBe(404);
  });
});

describe('permissões por pessoa', () => {
  it('familiar sem permissão de download não recebe o original', async () => {
    const r = await call('POST', '/media/sign', { jwt: 'jwt-vo', body: { ids: [M.a1], variant: 'original' } });
    expect(r.status).toBe(403);
  });

  it('na web, quem não pode tirar print não vê as fotos', async () => {
    const r = await call('POST', '/media/sign', { jwt: 'jwt-vo', body: { ids: [M.a1], variant: 'display' }, headers: { 'x-client': 'web' } });
    expect(r.status).toBe(403);
    const ok = await call('POST', '/media/sign', { jwt: 'jwt-ana', body: { ids: [M.a1], variant: 'display' }, headers: { 'x-client': 'web' } });
    expect(ok.status).toBe(200);
  });

  it('familiar sem permissão de envio não reserva upload', async () => {
    const r = await call('POST', '/uploads', { jwt: 'jwt-vo', body: { familyId: F.A, sha256: 'f'.repeat(64), takenAt: '2026-12-01T10:00:00Z', source: 'exif', kind: 'photo', mime: 'image/jpeg', childIds: ['h'] } });
    expect(r.status).toBe(403);
  });
});

describe('envio para o Drive', () => {
  it('cria três envios retomáveis na pasta da família e conclui depois de conferir os arquivos', async () => {
    const begin = await call('POST', '/uploads', { jwt: 'jwt-ana', body: { familyId: F.A, sha256: '9'.repeat(64), takenAt: '2026-12-01T10:00:00Z', source: 'exif', kind: 'photo', mime: 'image/jpeg', childIds: ['h'] } });
    const d = (await begin.json()) as any;
    expect(d.duplicate).toBe(false);
    for (const v of ['original', 'display', 'thumb']) expect(d.sessions[v]).toContain(`parents=pastaA&m=${d.mediaId}&v=${v}`);
    for (const v of ['original', 'display', 'thumb']) drive['f' + v] = { parents: ['pastaA'], appProperties: { aconchegoMedia: d.mediaId, variant: v }, bytes: new Uint8Array() };
    const r = await call('POST', `/uploads/${d.mediaId}/complete`, { jwt: 'jwt-ana', body: { files: { original: 'foriginal', display: 'fdisplay', thumb: 'fthumb' } } });
    expect(r.status).toBe(200);
    expect(completed).toEqual([{ p_media: d.mediaId, p_original: 'foriginal', p_display: 'fdisplay', p_thumb: 'fthumb' }]);
  });

  it('foto repetida não abre envio no Drive', async () => {
    const r = await call('POST', '/uploads', { jwt: 'jwt-ana', body: { familyId: F.A, sha256: 'a'.repeat(64), takenAt: '2026-12-01T10:00:00Z', source: 'exif', kind: 'photo', mime: 'image/jpeg', childIds: ['h'] } });
    expect(await r.json()).toEqual({ duplicate: true, mediaId: M.a1 });
    expect(sessionN).toBe(0);
  });
});

describe('conexão com o Google Drive', () => {
  it('só o administrador gera o link de conexão, e só com retorno permitido', async () => {
    expect((await call('POST', '/drive/connect-url', { jwt: 'jwt-vo', body: { familyId: F.A, returnTo: 'aconchego://familia' } })).status).toBe(403);
    expect((await call('POST', '/drive/connect-url', { jwt: 'jwt-ana', body: { familyId: F.A, returnTo: 'https://malicioso.test' } })).status).toBe(400);
    const r = await call('POST', '/drive/connect-url', { jwt: 'jwt-ana', body: { familyId: F.A, returnTo: 'aconchego://familia' } });
    const u = new URL(((await r.json()) as any).url);
    expect(u.searchParams.get('scope')).toBe('https://www.googleapis.com/auth/drive.file');
    expect(u.searchParams.get('access_type')).toBe('offline');
  });

  it('retorno do Google com pedido forjado é recusado', async () => {
    expect((await call('GET', '/drive/callback?code=bom&state=forjado.abc')).status).toBe(400);
  });

  it('retorno válido cria a pasta e guarda o token cifrado', async () => {
    const state = await sign({ f: F.A, u: U.ana, r: 'aconchego://familia', e: Math.floor(Date.now() / 1000) + 60 }, env.SIGNING_SECRET);
    const r = await call('GET', `/drive/callback?code=bom&state=${state}`);
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('aconchego://familia?drive=ok');
    const saved = driveRows.at(-1)!;
    expect(saved.folder_id).toBe('pasta-nova');
    expect(saved.refresh_token_enc).not.toContain('refresh-novo');
    expect(await decrypt(saved.refresh_token_enc, key32)).toBe('refresh-novo');
  });
});
