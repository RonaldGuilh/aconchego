export type Role = 'admin' | 'coadmin' | 'family';

/** O que cada pessoa pode fazer. Administradores e coadministradores podem tudo. */
export type Perms = {
  canUpload: boolean;
  uploadNeedsApproval: boolean;
  canDownload: boolean;
  canShare: boolean;
  canScreenshot: boolean;
  canComment: boolean;
  watermark: boolean;
};

export type NotifyPrefs = { media: boolean; comments: boolean; likes: boolean };

export type Family = {
  id: string;
  name: string;
  role: Role;
  /** minhas permissões nesta família */
  me: Perms;
  prefs: NotifyPrefs;
  driveConnected: boolean;
  driveEmail?: string | null;
};
export type Child = { id: string; familyId: string; name: string; birthDate: string | null; dueDate: string | null };
export type Member = {
  userId: string;
  name: string;
  role: Role;
  status: 'pending' | 'active' | 'removed';
  relation: string | null;
  requestedAt: string;
  perms: Perms;
};
export type Media = {
  id: string;
  familyId: string;
  kind: 'photo' | 'video';
  status: 'uploading' | 'pending_approval' | 'ready';
  takenAt: string; // ISO
  takenAtSource: 'exif' | 'file' | 'manual';
  childIds: string[];
  width?: number | null;
  height?: number | null;
  uploaderId: string;
};
export type Variant = 'original' | 'display' | 'thumb';

export type Comment = { id: string; mediaId: string; authorId: string; authorName: string; body: string; createdAt: string };
export type Social = { likes: { userId: string; name: string }[]; comments: Comment[] };

export type NotificationKind = 'new_media' | 'comment' | 'like' | 'join_request' | 'approved' | 'media_pending' | 'media_approved';
export type AppNotification = {
  id: string;
  kind: NotificationKind;
  count: number;
  actorName: string;
  mediaId: string | null;
  childNames: string | null;
  commentBody: string | null;
  createdAt: string;
  read: boolean;
};

export type Invite = { id: string; label: string | null; createdAt: string; expiresAt: string; uses: number; maxUses: number; revoked: boolean };
export type InvitePreview = { valid: true; familyName: string; invitedBy: string } | { valid: false; reason: 'not_found' | 'revoked' | 'expired' | 'used_up' };
export type PendingRequest = { familyId: string; familyName: string; requestedAt: string };

export const ADMIN_PERMS: Perms = { canUpload: true, uploadNeedsApproval: false, canDownload: true, canShare: true, canScreenshot: true, canComment: true, watermark: false };
export const NEW_MEMBER_PERMS: Perms = { canUpload: false, uploadNeedsApproval: true, canDownload: false, canShare: false, canScreenshot: false, canComment: true, watermark: false };
