import type { Transport } from './uploadQueue';
import type { Child, Family, Media, Member, Variant } from './types';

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
  if (/forbidden|permiss/i.test(m)) return 'Você não tem permissão para isso.';
  return m || 'Algo deu errado. Tente de novo.';
}
