export type Role = 'admin' | 'coadmin' | 'family';

export type Family = { id: string; name: string; role: Role; driveConnected: boolean; driveEmail?: string | null };
export type Child = { id: string; familyId: string; name: string; birthDate: string | null; dueDate: string | null };
export type Member = { userId: string; name: string; role: Role; status: 'pending' | 'active' | 'removed' };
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
