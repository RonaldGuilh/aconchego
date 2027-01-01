import { startOfDay } from './dates';

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const DAY = 864e5;

/**
 * Idade em português a partir do nascimento: "3 meses e 12 dias", "1 ano e 2 meses".
 * Antes do nascimento (ou sem nascimento, com data prevista) devolve a semana de gestação.
 */
export function ageLabel(birth: Date | null, due: Date | null, at: Date): string {
  const day = startOfDay(at);
  if (birth && day >= startOfDay(birth)) return ageSinceBirth(startOfDay(birth), day);
  const ref = due ?? (birth ? new Date(birth.getFullYear(), birth.getMonth(), birth.getDate()) : null);
  if (!ref) return '';
  const daysToDue = Math.round((startOfDay(ref).getTime() - day.getTime()) / DAY);
  const week = Math.floor((280 - daysToDue) / 7);
  if (week < 1) return 'Antes da gestação';
  if (week > 42) return 'Gestação';
  return `Gestação · ${plural(week, 'semana', 'semanas')}`;
}

/** Soma meses mantendo o dia, ou o último dia do mês quando ele não existe (31/01 + 1 mês = 28/02). */
function addMonths(d: Date, n: number): Date {
  const y = d.getFullYear(), m = d.getMonth() + n;
  const last = new Date(y, m + 1, 0).getDate();
  return new Date(y, m, Math.min(d.getDate(), last));
}

function ageSinceBirth(birth: Date, at: Date): string {
  let months = (at.getFullYear() - birth.getFullYear()) * 12 + at.getMonth() - birth.getMonth();
  while (months > 0 && addMonths(birth, months) > at) months--;
  const d = Math.round((at.getTime() - addMonths(birth, months).getTime()) / DAY);
  const y = Math.floor(months / 12), m = months % 12;
  if (y >= 1) return plural(y, 'ano', 'anos') + (m ? ` e ${plural(m, 'mês', 'meses')}` : '');
  if (months === 0) return d === 0 ? 'Dia do nascimento' : plural(d, 'dia', 'dias');
  return plural(months, 'mês', 'meses') + (d ? ` e ${plural(d, 'dia', 'dias')}` : '');
}
