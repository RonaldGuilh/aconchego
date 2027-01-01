import { describe, expect, it } from 'vitest';
import { ageLabel } from '../src/lib/age';
import { parseBr, parseDay } from '../src/lib/dates';

const d = (s: string) => parseDay(s)!;

describe('idade a partir do nascimento', () => {
  it.each([
    ['2026-05-29', '2026-05-29', 'Dia do nascimento'],
    ['2026-05-29', '2026-05-30', '1 dia'],
    ['2026-05-29', '2026-06-20', '22 dias'],
    ['2026-05-29', '2026-06-29', '1 mês'],
    ['2026-05-29', '2026-09-10', '3 meses e 12 dias'],
    ['2026-05-29', '2027-01-01', '7 meses e 3 dias'],
    ['2026-01-31', '2026-03-01', '1 mês e 1 dia'],
    ['2024-02-29', '2025-02-28', '1 ano'],
    ['2024-02-29', '2025-02-27', '11 meses e 29 dias'],
    ['2025-10-15', '2026-12-20', '1 ano e 2 meses'],
    ['2024-10-15', '2027-01-01', '2 anos e 2 meses'],
    ['2024-10-15', '2026-10-15', '2 anos'],
  ])('nascido em %s, em %s → %s', (birth, at, label) => {
    expect(ageLabel(d(birth), null, d(at))).toBe(label);
  });

  it('ignora a hora do dia (foto tirada às 23h conta o dia certo)', () => {
    expect(ageLabel(d('2026-05-29'), null, new Date(2026, 8, 10, 23, 59))).toBe('3 meses e 12 dias');
  });
});

describe('fotos da gestação', () => {
  it('usa a data prevista do parto para a semana', () => {
    expect(ageLabel(null, d('2026-06-05'), d('2026-01-16'))).toBe('Gestação · 20 semanas');
    expect(ageLabel(null, d('2026-06-05'), d('2026-06-04'))).toBe('Gestação · 39 semanas');
  });
  it('antes de nascer, com nascimento e data prevista, mostra a gestação', () => {
    expect(ageLabel(d('2026-05-29'), d('2026-06-05'), d('2026-05-01'))).toBe('Gestação · 35 semanas');
  });
  it('sem data prevista, estima pela data de nascimento', () => {
    expect(ageLabel(d('2026-05-29'), null, d('2026-01-16'))).toBe('Gestação · 21 semanas');
  });
});

describe('datas digitadas', () => {
  it('aceita DD/MM/AAAA e recusa datas impossíveis', () => {
    expect(parseBr('29/05/2026')?.getDate()).toBe(29);
    expect(parseBr('31/02/2026')).toBeNull();
    expect(parseBr('2026-05-29')).toBeNull();
  });
  it('data só-dia não escorrega para o dia anterior por causa do fuso', () => {
    expect(parseDay('2026-05-29')!.getDate()).toBe(29);
  });
});
