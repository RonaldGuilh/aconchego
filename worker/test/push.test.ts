import { describe, expect, it, vi } from 'vitest';
import { dispatchPushes, pushText, type PushRow } from '../src/push';

const row = (o: Partial<PushRow>): PushRow => ({
  id: 'n1', user_id: 'u1', kind: 'new_media', count: 1, family_name: 'Família Souza', actor_name: 'Ana Souza',
  media_id: 'm1', child_names: 'Helena', comment_body: null, tokens: ['ExponentPushToken[a]'], wanted: true, ...o,
});

describe('texto das notificações', () => {
  it('fotos novas, no singular e agrupadas', () => {
    expect(pushText(row({})).body).toBe('Ana adicionou uma foto nova de Helena');
    expect(pushText(row({ count: 12, child_names: 'Helena e Theo' })).body).toBe('Ana adicionou 12 fotos novas de Helena e Theo');
  });
  it('comentário leva o texto e abre a foto', () => {
    const t = pushText(row({ kind: 'comment', comment_body: 'Que fofura!' }));
    expect(t.body).toBe('Ana comentou numa foto de Helena: “Que fofura!”');
    expect(t.url).toBe('/foto/m1');
  });
  it('pedido para entrar abre a aba Família; foto aguardando abre a tela de aprovação', () => {
    expect(pushText(row({ kind: 'join_request', media_id: null })).url).toBe('/familia');
    expect(pushText(row({ kind: 'media_pending', count: 3 })).body).toBe('Ana enviou 3 fotos que esperam sua aprovação');
  });
});

describe('envio para o Expo', () => {
  it('envia só o que a pessoa quer, esquece aparelhos desinstalados e marca tudo como processado', async () => {
    const calls: Record<string, unknown>[] = [];
    const rpc = vi.fn(async (fn: string, args: unknown) => {
      calls.push({ fn, args });
      if (fn === 'pending_pushes') {
        return [
          row({ id: 'n1', tokens: ['ExponentPushToken[ok]', 'ExponentPushToken[morto]'] }),
          row({ id: 'n2', wanted: false }), // desligou esse tipo de aviso
          row({ id: 'n3', tokens: [] }), // não tem o app no celular
        ];
      }
      return null;
    });
    let sentBody: { to: string; title: string; body: string }[] = [];
    const doFetch = vi.fn(async (_u: RequestInfo | URL, init?: RequestInit) => {
      sentBody = JSON.parse(String(init?.body));
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer tok');
      return new Response(JSON.stringify({ data: [{ status: 'ok' }, { status: 'error', details: { error: 'DeviceNotRegistered' } }] }));
    });
    const r = await dispatchPushes(rpc, 'tok', doFetch as unknown as typeof fetch);
    expect(sentBody.map((m) => m.to)).toEqual(['ExponentPushToken[ok]', 'ExponentPushToken[morto]']);
    expect(sentBody[0].title).toBe('Família Souza');
    expect(r).toEqual({ checked: 3, sent: 1, forgotten: 1 });
    expect(calls).toContainEqual({ fn: 'forget_push_tokens', args: { p_tokens: ['ExponentPushToken[morto]'] } });
    expect(calls).toContainEqual({ fn: 'mark_pushed', args: { p_ids: ['n1', 'n2', 'n3'] } });
  });

  it('se o Expo estiver fora do ar, não marca como enviado (tenta no próximo minuto)', async () => {
    const rpc = vi.fn(async (fn: string) => (fn === 'pending_pushes' ? [row({})] : null));
    const doFetch = vi.fn(async () => new Response('fora', { status: 503 }));
    await expect(dispatchPushes(rpc, undefined, doFetch as unknown as typeof fetch)).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalledWith('mark_pushed', expect.anything());
  });

  it('fila vazia não chama o Expo', async () => {
    const doFetch = vi.fn();
    expect(await dispatchPushes(async () => [], undefined, doFetch as unknown as typeof fetch)).toEqual({ checked: 0, sent: 0, forgotten: 0 });
    expect(doFetch).not.toHaveBeenCalled();
  });
});
