// Envia os avisos da família para o celular (Expo Push). Roda a cada minuto (Cron Trigger).
// O texto nunca leva a foto; leva só quem fez o quê.
export type PushRow = {
  id: string;
  user_id: string;
  kind: 'new_media' | 'comment' | 'like' | 'join_request' | 'approved' | 'media_pending' | 'media_approved';
  count: number;
  family_name: string;
  actor_name: string;
  media_id: string | null;
  child_names: string | null;
  comment_body: string | null;
  tokens: string[];
  wanted: boolean;
};

const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';

export function pushText(r: Pick<PushRow, 'kind' | 'count' | 'actor_name' | 'child_names' | 'comment_body' | 'media_id'>) {
  const who = r.actor_name.split(' ')[0] || r.actor_name;
  const de = r.child_names ? ` de ${r.child_names}` : '';
  const fotos = (n: number, um: string, varias: string) => (n > 1 ? `${n} ${varias}` : um);
  switch (r.kind) {
    case 'new_media':
      return { body: `${who} adicionou ${fotos(r.count, 'uma foto nova', 'fotos novas')}${de}`, url: '/' };
    case 'comment':
      return { body: `${who} comentou numa foto${de}${r.comment_body ? `: “${r.comment_body}”` : ''}`, url: `/foto/${r.media_id}` };
    case 'like':
      return { body: `${who} curtiu uma foto${de}`, url: `/foto/${r.media_id}` };
    case 'join_request':
      return { body: `${who} pediu para entrar na família. Toque para aprovar ou recusar.`, url: '/familia' };
    case 'approved':
      return { body: 'Seu pedido foi aprovado! Toque para ver as fotos.', url: '/' };
    case 'media_pending':
      return { body: `${who} enviou ${fotos(r.count, 'uma foto', 'fotos')} que ${r.count > 1 ? 'esperam' : 'espera'} sua aprovação`, url: '/aprovar' };
    case 'media_approved':
      return { body: 'Sua foto foi aprovada e já aparece para a família.', url: r.media_id ? `/foto/${r.media_id}` : '/' };
  }
}

type Rpc = (fn: string, args: unknown) => Promise<unknown>;

export async function dispatchPushes(rpc: Rpc, accessToken?: string, doFetch: typeof fetch = fetch) {
  const rows = ((await rpc('pending_pushes', { p_limit: 300 })) ?? []) as PushRow[];
  if (!rows.length) return { checked: 0, sent: 0, forgotten: 0 };
  const messages = rows
    .filter((r) => r.wanted && r.tokens.length)
    .flatMap((r) => {
      const t = pushText(r);
      return r.tokens.map((to) => ({ to, title: r.family_name, body: t.body, data: { url: t.url }, sound: 'default', priority: 'high' as const, channelId: 'familia' }));
    });
  const dead = new Set<string>();
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const res = await doFetch(EXPO_PUSH, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify(chunk),
    });
    // Expo fora do ar: não marca como enviado, tenta de novo no próximo minuto
    if (!res.ok) throw new Error(`expo push ${res.status}`);
    const out = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
    (out.data ?? []).forEach((ticket, j) => {
      if (ticket.status === 'ok') sent++;
      else if (ticket.details?.error === 'DeviceNotRegistered') dead.add(chunk[j].to);
    });
  }
  if (dead.size) await rpc('forget_push_tokens', { p_tokens: [...dead] });
  await rpc('mark_pushed', { p_ids: rows.map((r) => r.id) });
  return { checked: rows.length, sent, forgotten: dead.size };
}
