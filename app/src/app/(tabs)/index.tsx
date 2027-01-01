import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { ChildPicker } from '../../components/ChildPicker';
import { PhotoGrid } from '../../components/PhotoGrid';
import { type as T, useTheme } from '../../components/theme';
import { Body, Button, Card, Notice, Progress, Row, Screen, Small, Title } from '../../components/ui';
import { ageLabel } from '../../lib/age';
import { formatLong, parseDay } from '../../lib/dates';
import { backend } from '../../lib/index';
import { enablePush, pushPermission } from '../../lib/push';
import { useApp } from '../../lib/store';
import { byDay, forChild } from '../../lib/timeline';
import { summarize } from '../../lib/uploadQueue';

export default function Inicio() {
  const { children: kids, approved: media, media: all, childId, setChildId, uploads, family, unread, session } = useApp();
  const [askPush, setAskPush] = useState(false);
  useEffect(() => {
    let live = true;
    pushPermission().then((p) => live && setAskPush(p === 'undetermined'));
    return () => {
      live = false;
    };
  }, []);
  const router = useRouter();
  const { c, wide } = useTheme();
  const kid = kids.find((k) => k.id === childId) ?? kids[0];
  const list = useMemo(() => forChild(media, kid?.id ?? null), [media, kid?.id]);
  const sections = useMemo(() => byDay(list, kid), [list, kid]);
  const up = summarize(uploads, false);
  const birth = parseDay(kid?.birthDate), due = parseDay(kid?.dueDate);

  const isAdmin = family?.role !== 'family';
  const waiting = all.filter((m) => m.status === 'pending_approval');
  const mineWaiting = waiting.filter((m) => m.uploaderId === session?.userId).length;

  const header = (
    <View style={{ paddingTop: wide ? 28 : 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}><Title>{family?.name ?? 'Aconchego'}</Title></View>
        <Pressable accessibilityRole="button" accessibilityLabel={unread ? `Avisos, ${unread} novos` : 'Avisos'} onPress={() => router.push('/avisos')}
          style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="bell" color={c.ink} size={26} />
          {unread ? (
            <View style={{ position: 'absolute', top: 4, right: 4, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: c.coral, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
              <Text style={{ color: c.onCoral, fontSize: 13, fontWeight: '800' }}>{unread > 9 ? '9+' : unread}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
      {isAdmin && waiting.length ? (
        <Card style={{ backgroundColor: c.warn, gap: 10 }}>
          <Body>{waiting.length === 1 ? '1 foto enviada pela família espera sua aprovação.' : `${waiting.length} fotos enviadas pela família esperam sua aprovação.`}</Body>
          <Button label="Ver e aprovar" onPress={() => router.push('/aprovar')} />
        </Card>
      ) : null}
      {!isAdmin && mineWaiting ? <Notice tone="info">{mineWaiting === 1 ? 'Sua foto está esperando a aprovação do administrador.' : `${mineWaiting} fotos suas estão esperando a aprovação do administrador.`}</Notice> : null}
      {askPush ? (
        <Card style={{ backgroundColor: c.sky, gap: 10 }}>
          <Body>Quer ser avisado no celular quando chegarem fotos novas ou alguém comentar?</Body>
          <Row>
            <Button label="Quero ser avisado" icon="bell" onPress={async () => { await enablePush((t, p) => backend.registerPushToken(t, p)).catch(() => false); setAskPush(false); }} />
            <Button label="Agora não" kind="soft" onPress={() => setAskPush(false)} />
          </Row>
        </Card>
      ) : null}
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
      {family?.me.canUpload ? <Button label="Adicionar fotos" icon="plus" onPress={() => router.push('/adicionar')} /> : null}
    </Card>
  );

  return (
    <Screen scroll={false} padded={false}>
      <PhotoGrid sections={sections} header={header} empty={empty} />
    </Screen>
  );
}
