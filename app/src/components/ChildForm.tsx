import { useState } from 'react';
import { Body, Button, Chip, Field, Row } from './ui';
import { formatBr, parseBr, startOfDay, toDay } from '../lib/dates';

export type ChildInput = { name: string; birthDate: string | null; dueDate: string | null };

/** Nome, nascimento ou data prevista do parto. Datas digitadas como 29/05/2026. */
export function ChildForm({ submitLabel, onSubmit }: { submitLabel: string; onSubmit: (c: ChildInput) => Promise<void> }) {
  const [name, setName] = useState('');
  const [born, setBorn] = useState(true);
  const [birth, setBirth] = useState('');
  const [due, setDue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mask = (t: string) => {
    const d = t.replace(/\D/g, '').slice(0, 8);
    return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join('/');
  };
  const today = startOfDay(new Date());
  const b = parseBr(birth), dd = parseBr(due);
  const birthError = born && birth.length === 10 && (!b || b > today) ? 'Confira a data (dia/mês/ano, até hoje).' : null;
  const dueError = due.length === 10 && !dd ? 'Confira a data (dia/mês/ano).' : null;
  const valid = name.trim() && !birthError && !dueError && (born ? !!b : !!dd);

  return (
    <>
      <Field label="Nome" value={name} onChangeText={setName} placeholder="Ex.: Helena" autoCapitalize="words" />
      <Row style={{ marginBottom: 16 }}>
        <Chip label="Já nasceu" selected={born} onPress={() => setBorn(true)} />
        <Chip label="Ainda na barriga" selected={!born} onPress={() => setBorn(false)} />
      </Row>
      {born ? (
        <Field label="Data de nascimento" value={birth} onChangeText={(t) => setBirth(mask(t))} keyboardType="number-pad" placeholder={formatBr(today)} error={birthError} hint="Dia/mês/ano. A idade nas fotos é calculada a partir dela." />
      ) : null}
      <Field
        label={born ? 'Data prevista do parto (opcional)' : 'Data prevista do parto'}
        value={due}
        onChangeText={(t) => setDue(mask(t))}
        keyboardType="number-pad"
        placeholder="05/06/2026"
        error={dueError}
        hint="Serve para mostrar a semana de gestação nas fotos da barriga."
      />
      {error ? <Body style={{ marginBottom: 10 }}>{error}</Body> : null}
      <Button
        label={submitLabel}
        disabled={!valid}
        onPress={async () => {
          setError(null);
          try {
            await onSubmit({ name: name.trim(), birthDate: born && b ? toDay(b) : null, dueDate: dd ? toDay(dd) : null });
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          }
        }}
      />
    </>
  );
}
