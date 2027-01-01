import { describe, expect, it } from 'vitest';
import { byDay, byMonth, forChild } from '../src/lib/timeline';
import type { Child, Media } from '../src/lib/types';

const helena: Child = { id: 'h', familyId: 'f', name: 'Helena', birthDate: '2026-05-29', dueDate: null };
const m = (id: string, takenAt: string, childIds = ['h']): Media => ({ id, familyId: 'f', kind: 'photo', status: 'ready', takenAt, takenAtSource: 'exif', childIds, uploaderId: 'u' });
const list = [m('1', new Date(2026, 11, 12, 9).toISOString()), m('2', new Date(2026, 11, 12, 18).toISOString(), ['h', 't']),
  m('3', new Date(2026, 10, 30, 8).toISOString()), m('4', new Date(2026, 11, 1).toISOString(), ['t'])];

describe('organização por data', () => {
  it('filtra por filho (foto em mais de um filho aparece nos dois) e ordena da mais nova', () => {
    expect(forChild(list, 'h').map((x) => x.id)).toEqual(['2', '1', '3']);
    expect(forChild(list, 't').map((x) => x.id)).toEqual(['2', '4']);
  });
  it('agrupa por dia com a idade daquele dia', () => {
    const s = byDay(forChild(list, 'h'), helena);
    expect(s.map((x) => [x.title, x.subtitle, x.items.length])).toEqual([
      ['12 de dezembro de 2026', '6 meses e 13 dias', 2],
      ['30 de novembro de 2026', '6 meses e 1 dia', 1],
    ]);
  });
  it('agrupa por mês para a linha do tempo', () => {
    expect(byMonth(forChild(list, 'h'), helena).map((x) => x.title)).toEqual(['Dezembro de 2026', 'Novembro de 2026']);
  });
});
