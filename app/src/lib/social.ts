import type { AppNotification, Perms, Role } from './types';

/** Texto de cada aviso (o mesmo que vai na notificação do celular). */
export function notificationText(n: Pick<AppNotification, 'kind' | 'count' | 'actorName' | 'childNames' | 'commentBody' | 'mediaId'>) {
  const who = n.actorName.split(' ')[0] || n.actorName;
  const de = n.childNames ? ` de ${n.childNames}` : '';
  const many = n.count > 1;
  switch (n.kind) {
    case 'new_media':
      return { text: `${who} adicionou ${many ? `${n.count} fotos novas` : 'uma foto nova'}${de}`, href: '/' };
    case 'comment':
      return { text: `${who} comentou numa foto${de}${n.commentBody ? `: “${n.commentBody}”` : ''}`, href: `/foto/${n.mediaId}` };
    case 'like':
      return { text: `${who} curtiu uma foto${de}`, href: `/foto/${n.mediaId}` };
    case 'join_request':
      return { text: `${who} pediu para entrar na família`, href: '/familia' };
    case 'approved':
      return { text: 'Seu pedido foi aprovado. Bem-vindo à família!', href: '/' };
    case 'media_pending':
      return { text: `${who} enviou ${many ? `${n.count} fotos que esperam` : 'uma foto que espera'} sua aprovação`, href: '/aprovar' };
    case 'media_approved':
      return { text: 'Sua foto foi aprovada e já aparece para a família', href: n.mediaId ? `/foto/${n.mediaId}` : '/' };
  }
}

/** "agora", "há 5 min", "há 3 h", "ontem", "12 de dez." */
export function timeAgo(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const s = Math.max(0, (now.getTime() - d.getTime()) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d.getTime() >= startToday) return `há ${Math.floor(s / 3600)} h`;
  if (d.getTime() >= startToday - 86400000) return 'ontem';
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

/** Perfis prontos de permissão, para não ter que pensar em cada chave. */
export const PRESETS: { key: string; label: string; hint: string; perms: Perms }[] = [
  { key: 'ver', label: 'Só ver e comentar', hint: 'Vê as fotos, curte e comenta. Não baixa nem envia.', perms: { canUpload: false, uploadNeedsApproval: true, canDownload: false, canShare: false, canScreenshot: false, canComment: true, watermark: false } },
  { key: 'enviar', label: 'Ver e enviar fotos', hint: 'Também envia fotos, que você aprova antes de aparecerem.', perms: { canUpload: true, uploadNeedsApproval: true, canDownload: false, canShare: false, canScreenshot: false, canComment: true, watermark: false } },
  { key: 'proximo', label: 'Família próxima', hint: 'Envia sem precisar de aprovação, baixa e compartilha.', perms: { canUpload: true, uploadNeedsApproval: false, canDownload: true, canShare: true, canScreenshot: true, canComment: true, watermark: false } },
];

export function presetOf(p: Perms): string | null {
  const keys = Object.keys(p) as (keyof Perms)[];
  return PRESETS.find((x) => keys.every((k) => x.perms[k] === p[k]))?.key ?? null;
}

export const PERM_LABELS: { key: keyof Perms; label: string; hint: string }[] = [
  { key: 'canComment', label: 'Comentar', hint: 'Curtir sempre pode.' },
  { key: 'canUpload', label: 'Enviar fotos', hint: '' },
  { key: 'uploadNeedsApproval', label: 'Fotos enviadas precisam da sua aprovação', hint: '' },
  { key: 'canDownload', label: 'Salvar fotos no aparelho', hint: 'Baixa a foto original.' },
  { key: 'canShare', label: 'Enviar fotos para fora do app', hint: 'WhatsApp, e-mail…' },
  { key: 'canScreenshot', label: 'Tirar print e ver pela web', hint: 'No navegador não dá para detectar print.' },
];

export const ROLE_LABEL: Record<Role, string> = { admin: 'Administrador', coadmin: 'Coadministrador', family: 'Familiar' };

/** Quem pode mexer em quem (mesma regra do banco, só para mostrar ou esconder botões). */
export function canManage(me: Role, target: Role, self: boolean) {
  if (self || target === 'admin' || me === 'family') return false;
  return me === 'admin' || target === 'family';
}

// ------------------------------------------------------------------ links de convite
/** Aceita o link inteiro, só o código, ou o link do app (aconchego://convite/...). */
export function parseInviteInput(input: string): string | null {
  const t = input.trim();
  const m = t.match(/convite\/([A-Za-z0-9_-]{16,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{16,}$/.test(t) ? t : null;
}

export function inviteUrl(token: string, base: string) {
  return `${base.replace(/\/$/, '')}/convite/${token}`;
}

export function inviteMessage(familyName: string, url: string, days: number) {
  return `Você foi convidado para o álbum da ${familyName} no Aconchego. Toque no link para pedir acesso (vale ${days} dias):\n${url}`;
}
