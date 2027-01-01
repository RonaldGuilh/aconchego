import { describe, expect, it } from 'vitest';
import { canManage, inviteUrl, notificationText, parseInviteInput, presetOf, PRESETS, timeAgo } from '../src/lib/social';
import { NEW_MEMBER_PERMS } from '../src/lib/types';

describe('avisos', () => {
  const base = { count: 1, actorName: 'Vó Lúcia', childNames: 'Helena', commentBody: null, mediaId: 'm1' };
  it('usa o primeiro nome e agrupa fotos', () => {
    expect(notificationText({ ...base, kind: 'new_media' }).text).toBe('Vó adicionou uma foto nova de Helena');
    expect(notificationText({ ...base, kind: 'new_media', count: 8 }).text).toBe('Vó adicionou 8 fotos novas de Helena');
  });
  it('comentário mostra o texto e leva para a foto', () => {
    const n = notificationText({ ...base, kind: 'comment', commentBody: 'Linda!' });
    expect(n.text).toBe('Vó comentou numa foto de Helena: “Linda!”');
    expect(n.href).toBe('/foto/m1');
  });
  it('pedido para entrar leva para a aba Família', () => {
    expect(notificationText({ ...base, kind: 'join_request' }).href).toBe('/familia');
  });
  it('tempo relativo', () => {
    const now = new Date(2027, 0, 10, 15, 0);
    expect(timeAgo(new Date(2027, 0, 10, 14, 59, 30).toISOString(), now)).toBe('agora');
    expect(timeAgo(new Date(2027, 0, 10, 14, 20).toISOString(), now)).toBe('há 40 min');
    expect(timeAgo(new Date(2027, 0, 10, 9, 0).toISOString(), now)).toBe('há 6 h');
    expect(timeAgo(new Date(2027, 0, 9, 22, 0).toISOString(), now)).toBe('ontem');
  });
});

describe('permissões', () => {
  it('quem acabou de entrar cai no perfil "só ver e comentar"', () => {
    expect(presetOf(NEW_MEMBER_PERMS)).toBe('ver');
    expect(presetOf({ ...NEW_MEMBER_PERMS, canDownload: true })).toBeNull();
    expect(PRESETS.map((p) => presetOf(p.perms))).toEqual(['ver', 'enviar', 'proximo']);
  });
  it('mesma regra do banco sobre quem mexe em quem', () => {
    expect(canManage('admin', 'coadmin', false)).toBe(true);
    expect(canManage('coadmin', 'family', false)).toBe(true);
    expect(canManage('coadmin', 'coadmin', false)).toBe(false);
    expect(canManage('admin', 'admin', true)).toBe(false);
    expect(canManage('family', 'family', false)).toBe(false);
    expect(canManage('admin', 'family', true)).toBe(false);
  });
});

describe('links de convite', () => {
  const tok = 'AbCdEfGhIjKlMnOpQrStUvWx';
  it('entende o link inteiro, o link do app e só o código', () => {
    expect(parseInviteInput(`https://ronald.github.io/aconchego/convite/${tok}`)).toBe(tok);
    expect(parseInviteInput(`aconchego://convite/${tok}`)).toBe(tok);
    expect(parseInviteInput(`  ${tok} `)).toBe(tok);
    expect(parseInviteInput('oi')).toBeNull();
  });
  it('monta o link com ou sem barra no fim', () => {
    expect(inviteUrl(tok, 'https://x.dev/app/')).toBe(`https://x.dev/app/convite/${tok}`);
  });
});
