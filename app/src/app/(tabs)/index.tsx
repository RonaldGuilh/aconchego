import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { ChildPicker } from '../../components/ChildPicker';
import { PhotoGrid } from '../../components/PhotoGrid';
import { type as T, useTheme } from '../../components/theme';
import { Body, Button, Card, Progress, Screen, Small, Title } from '../../components/ui';
import { ageLabel } from '../../lib/age';
import { formatLong, parseDay } from '../../lib/dates';
import { useApp } from '../../lib/store';
import { byDay, forChild } from '../../lib/timeline';
import { summarize } from '../../lib/uploadQueue';

export default function Inicio() {
  const { children: kids, media, childId, setChildId, uploads, family } = useApp();
  const router = useRouter();
  const { c, wide } = useTheme();
  const kid = kids.find((k) => k.id === childId) ?? kids[0];
  const list = useMemo(() => forChild(media, kid?.id ?? null), [media, kid?.id]);
  const sections = useMemo(() => byDay(list, kid), [list, kid]);
  const up = summarize(uploads, false);
  const birth = parseDay(kid?.birthDate), due = parseDay(kid?.dueDate);

  const header = (
    <View style={{ paddingTop: wide ? 28 : 18 }}>
      <Title>{family?.name ?? 'Aconchego'}</Title>
      {kids.length > 1 ? <ChildPicker kids={kids} selected={kid ? [kid.id] : []} onChange={([id]) => setChildId(id)} /> : null}
      {kid ? (
        <Card style={{ backgroundColor: c.rose }}>
          <Body style={{ fontSize: T.h2, fontWeight: '800' }}>{birth && birth <= new Date() ? `${kid.name} tem ${ageLabel(birth, due, new Date())}` : `${kid.name}: ${ageLabel(birth, due, new Date())}`}</Body>
          <Small>{birth ? `Nasceu em ${formatLong(birth)}` : due ? `Previsto para ${formatLong(due)}` : ''} · {list.length} {list.length === 1 ? 'foto' : 'fotos'}</Small>
        </Card>
      ) : null}
      {up.active > 0 ? (
        <Card>
          <Body style={{ fontWeight: '700', marginBottom: 8 }}>Enviando {up.active} {up.active === 1 ? 'foto' : 'fotos'}…</Body>
          <Progress value={up.progress} />
        </Card>
      ) : null}
    </View>
  );

  const empty = (
    <Card style={{ alignItems: 'flex-start', gap: 12 }}>
      <Body>Nenhuma foto de {kid?.name ?? 'seu filho'} ainda. Elas aparecem aqui organizadas por dia, com a idade de cada momento.</Body>
      <Button label="Adicionar fotos" icon="plus" onPress={() => router.push('/adicionar')} />
    </Card>
  );

  return (
    <Screen scroll={false} padded={false}>
      <PhotoGrid sections={sections} header={header} empty={empty} />
    </Screen>
  );
}
