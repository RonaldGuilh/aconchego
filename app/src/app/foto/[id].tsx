import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChildPicker } from '../../components/ChildPicker';
import { useTheme } from '../../components/theme';
import { Body, Button, Card, Field, Notice, Photo, Row, Small } from '../../components/ui';
import { ageLabel } from '../../lib/age';
import { friendlyError } from '../../lib/backend';
import { formatBr, formatLong, parseBr, parseDay } from '../../lib/dates';
import { backend } from '../../lib/index';
import { useApp } from '../../lib/store';

const SOURCE = { exif: 'data original do arquivo', file: 'data do arquivo (sem EXIF)', manual: 'data corrigida à mão' };

export default function Foto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { media, children: kids, family, session, refreshMedia } = useApp();
  const router = useRouter();
  const { c, wide } = useTheme();
  const m = media.find((x) => x.id === id);
  const [editing, setEditing] = useState<'date' | 'kids' | 'delete' | null>(null);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [sel, setSel] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!m) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: 18 }}>
        <Notice>Foto não encontrada.</Notice>
        <Button label="Voltar" onPress={close} />
      </SafeAreaView>
    );
  }
  const taken = new Date(m.takenAt);
  const canEdit = family?.role !== 'family' || m.uploaderId === session?.userId;
  const inPhoto = kids.filter((k) => m.childIds.includes(k.id));
  const run = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
      await refreshMedia();
      setEditing(null);
    } catch (e) {
      setError(friendlyError(e));
    }
  };
  const mask = (t: string, parts: number[], sep: string) => {
    const d = t.replace(/\D/g, '').slice(0, parts.reduce((a, b) => a + b));
    const out: string[] = [];
    let i = 0;
    for (const p of parts) { if (d.length > i) out.push(d.slice(i, i + p)); i += p; }
    return out.join(sep);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: wide ? 28 : 16, gap: 12, maxWidth: 1000, width: '100%', alignSelf: 'center' }}>
        <Button label="Voltar" kind="soft" icon="back" onPress={close} style={{ alignSelf: 'flex-start' }} />
        <Photo id={m.id} variant="display" label={`Foto de ${inPhoto.map((k) => k.name).join(' e ')} em ${formatLong(taken)}`} style={{ width: '100%', aspectRatio: m.width && m.height ? Math.max(0.6, Math.min(1.8, m.width / m.height)) : 1, borderRadius: 18, backgroundColor: c.card }} />
        <Card>
          <Body style={{ fontWeight: '800', fontSize: 22 }}>{formatLong(taken)}</Body>
          <Small>{taken.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · {SOURCE[m.takenAtSource]}</Small>
          {inPhoto.map((k) => (
            <Body key={k.id} style={{ marginTop: 8 }}>{k.name}: {ageLabel(parseDay(k.birthDate), parseDay(k.dueDate), taken)}</Body>
          ))}
        </Card>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {canEdit && editing === 'date' ? (
          <Card>
            <Field label="Data certa" value={date} onChangeText={(t) => setDate(mask(t, [2, 2, 4], '/'))} keyboardType="number-pad" placeholder="DD/MM/AAAA" />
            <Field label="Hora (opcional)" value={time} onChangeText={(t) => setTime(mask(t, [2, 2], ':'))} keyboardType="number-pad" placeholder="HH:MM" />
            <Row>
              <Button label="Salvar data" disabled={!parseBr(date)} onPress={() => run(async () => {
                const d = parseBr(date)!;
                const [h, mi] = /^\d{2}:\d{2}$/.test(time) ? time.split(':').map(Number) : [taken.getHours(), taken.getMinutes()];
                d.setHours(Math.min(h, 23), Math.min(mi, 59));
                await backend.setTakenAt(m.id, d.toISOString());
              })} />
              <Button label="Cancelar" kind="soft" onPress={() => setEditing(null)} />
            </Row>
          </Card>
        ) : null}
        {canEdit && editing === 'kids' ? (
          <Card>
            <Body style={{ marginBottom: 8 }}>Quem aparece nesta foto?</Body>
            <ChildPicker kids={kids} selected={sel} onChange={setSel} multi />
            <Row>
              <Button label="Salvar" disabled={!sel.length} onPress={() => run(() => backend.setChildren(m.id, sel))} />
              <Button label="Cancelar" kind="soft" onPress={() => setEditing(null)} />
            </Row>
          </Card>
        ) : null}
        {canEdit && editing === 'delete' ? (
          <Card>
            <Body style={{ marginBottom: 10 }}>Apagar esta foto do álbum? Ela some para toda a família.</Body>
            <Row>
              <Button label="Apagar" kind="danger" icon="trash" onPress={() => run(async () => { await backend.deleteMedia(m.id); close(); })} />
              <Button label="Cancelar" kind="soft" onPress={() => setEditing(null)} />
            </Row>
          </Card>
        ) : null}
        {canEdit && !editing ? (
          <View style={{ gap: 10 }}>
            <Button label="Corrigir data" kind="soft" onPress={() => { setDate(formatBr(taken)); setTime(''); setEditing('date'); }} />
            {kids.length > 1 ? <Button label="Escolher filhos da foto" kind="soft" onPress={() => { setSel(m.childIds); setEditing('kids'); }} /> : null}
            <Button label="Apagar foto" kind="danger" icon="trash" onPress={() => setEditing('delete')} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
