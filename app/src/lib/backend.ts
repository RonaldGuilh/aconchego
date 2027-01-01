import type { Transport } from './uploadQueue';
import type { AppNotification, Child, Family, Invite, InvitePreview, Media, Member, NotifyPrefs, PendingRequest, Perms, Role, Social, Variant } from './types';

export type Session = { userId: string; email: string };

export interface Backend {
  demo: boolean;
  getSession(): Promise<Session | null>;
  onAuthChange(cb: (s: Session | null) => void): () => void;
  sendCode(email: string): Promise<void>;
  verifyCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  hasConsent(): Promise<boolean>;
  acceptConsent(name: string): Promise<void>;
  myFamily(): Promise<Family | null>;
  createFamily(name: string): Promise<string>;
  children(familyId: string): Promise<Child[]>;
  addChild(familyId: string, c: { name: string; birthDate: string | null; dueDate: string | null }): Promise<void>;
  media(familyId: string): Promise<Media[]>;
  setTakenAt(mediaId: string, iso: string): Promise<void>;
  setChildren(mediaId: string, childIds: string[]): Promise<void>;
  deleteMedia(mediaId: string): Promise<void>;
  members(familyId: string): Promise<Member[]>;

  // ---- Fase 2: convites e pessoas
  createInvite(familyId: string, label: string): Promise<{ id: string; token: string; expiresAt: string }>;
  invites(familyId: string): Promise<Invite[]>;
  revokeInvite(inviteId: string): Promise<void>;
  /** Funciona antes de entrar: mostra só o nome da família e de quem convidou. */
  invitePreview(token: string): Promise<InvitePreview>;
  acceptInvite(token: string): Promise<'pending' | 'active'>;
  myPendingRequests(): Promise<PendingRequest[]>;
  cancelRequest(familyId: string): Promise<void>;
  /** Aprovar (status active), remover (status removed), mudar papel, parentesco ou permissões. */
  updateMember(familyId: string, userId: string, patch: Partial<Perms> & { role?: Role; status?: 'active' | 'removed'; relation?: string | null }): Promise<void>;
  rejectRequest(familyId: string, userId: string): Promise<void>;

  // ---- curtidas, comentários, aprovação de fotos
  social(mediaId: string): Promise<Social>;
  /** Quantas curtidas e comentários cada foto tem (para a grade). */
  socialCounts(familyId: string): Promise<Record<string, { likes: number; comments: number }>>;
  setLike(familyId: string, mediaId: string, liked: boolean): Promise<void>;
  addComment(familyId: string, mediaId: string, body: string): Promise<void>;
  deleteComment(commentId: string): Promise<void>;
  reviewMedia(mediaId: string, approve: boolean): Promise<void>;

  // ---- avisos
  notifications(familyId: string): Promise<AppNotification[]>;
  markNotificationsRead(familyId: string): Promise<void>;
  setNotifyPrefs(familyId: string, prefs: NotifyPrefs): Promise<void>;
  registerPushToken(token: string, platform: 'ios' | 'android'): Promise<void>;
  /** Endereço para conectar o Google Drive (só administrador). */
  driveConnectUrl(familyId: string, returnTo: string): Promise<string>;
  /** Links temporários (5 min) para exibir as fotos. */
  signUrls(ids: string[], variant: Variant): Promise<Record<string, string>>;
  transport: Transport;
}

export class AppError extends Error {}

export function friendlyError(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/network|fetch|conex/i.test(m)) return 'Sem conexão. Confira a internet e tente de novo.';
  if (/Token has expired|invalid.*otp|otp/i.test(m)) return 'Código inválido ou vencido. Peça um novo código.';
  if (/forbidden|permiss|row-level security/i.test(m)) return 'Você não tem permissão para isso.';
  if (/invite_invalid/.test(m)) return 'Este convite não vale mais. Peça um link novo a quem convidou você.';
  if (/consent_required/.test(m)) return 'Aceite a política de privacidade antes de continuar.';
  if (/check constraint|comments_body/.test(m)) return 'Escreva alguma coisa antes de enviar.';
  return m || 'Algo deu errado. Tente de novo.';
}
