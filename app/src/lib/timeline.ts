import { ageLabel } from './age';
import { formatLong, monthTitle, parseDay, startOfDay } from './dates';
import type { Child, Media } from './types';

export type Section = { key: string; title: string; subtitle: string; items: Media[] };

export function forChild(media: Media[], childId: string | null): Media[] {
  const list = childId ? media.filter((m) => m.childIds.includes(childId)) : media;
  return [...list].sort((a, b) => b.takenAt.localeCompare(a.takenAt));
}

function childAge(child: Child | undefined, at: Date) {
  return child ? ageLabel(parseDay(child.birthDate), parseDay(child.dueDate), at) : '';
}

/** Agrupa por dia (Início): "12 de dezembro de 2026" · "6 meses e 13 dias". */
export function byDay(media: Media[], child?: Child): Section[] {
  const map = new Map<string, Section>();
  for (const m of media) {
    const d = startOfDay(new Date(m.takenAt));
    const key = d.toDateString();
    if (!map.has(key)) map.set(key, { key, title: formatLong(d), subtitle: childAge(child, d), items: [] });
    map.get(key)!.items.push(m);
  }
  return [...map.values()];
}

/** Agrupa por mês (Linha do tempo), com a idade no começo do mês de cada grupo. */
export function byMonth(media: Media[], child?: Child): Section[] {
  const map = new Map<string, Section>();
  for (const m of media) {
    const t = new Date(m.takenAt);
    const key = `${t.getFullYear()}-${t.getMonth()}`;
    if (!map.has(key)) {
      const last = new Date(t.getFullYear(), t.getMonth() + 1, 0);
      map.set(key, { key, title: monthTitle(t), subtitle: childAge(child, last), items: [] });
    }
    map.get(key)!.items.push(m);
  }
  return [...map.values()];
}
