import * as WebBrowser from 'expo-web-browser';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { CHILD_COLORS, useTheme } from '../../components/theme';
import { Body, Button, Card, H2, Row, Screen, Small, Title } from '../../components/ui';
import { ageLabel } from '../../lib/age';
import { friendlyError } from '../../lib/backend';
import { config } from '../../lib/config';
import { parseDay } from '../../lib/dates';
import { backend, demoBackend } from '../../lib/index';
import { useApp } from '../../lib/store';
import { ROLE_LABEL as ROLE, timeAgo } from '../../lib/social';
import { NEW_MEMBER_PERMS, type Member } from '../../lib/types';

export default function Familia() {
  const { family, children: kids, refresh, session } = useApp();
  const router = useRouter();
  const { c } = useTheme();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (family) backend.members(family.id).then(setMembers).catch(() => undefined);
  }, [family]);
  useFocusEffect(
    useCallback(() => {
      load();
      refresh();
    }, [family?.id]), // eslint-disable-line react-hooks/exhaustive-deps
  );
  const requests = members.filter((m) => m.status === 'pending');
  const active = members.filter((m) => m.status === 'active');

  if (!family) return null;
  const isAdmin = family.role !== 'family';

  async function connectDrive() {
    setError(null);
    try {
      const web = Platform.OS === 'web';
      const returnTo = web ? `${config.webUrl || window.location.origin}/familia` : 'aconchego://familia';
      const url = await backend.driveConnectUrl(family!.id, returnTo);
      if (url && web) window.location.assign(url);
      else if (url) await WebBrowser.openAuthSessionAsync(url, returnTo);
      await refresh();
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  return (
    <Screen>
      <Title sub={`Você é ${ROLE[family.role].toLowerCase()}`}>{family.name}</Title>

      <H2>Onde as fotos ficam</H2>
      <Card>
        {family.driveConnected ? (
          <Body>Google Drive conectado. As fotos vão para a pasta “Aconchego”{family.driveEmail ? ` de ${family.driveEmail}` : ''}, sem compartilhamento público. Não mova nem apague arquivos dessa pasta pelo Drive.</Body>
        ) : (
          <>
            <Body style={{ marginBottom: 12 }}>{isAdmin ? 'Conecte o seu Google Drive. O app cria a pasta “Aconchego” e só enxerga os arquivos que ele mesmo criou.' : 'O administrador ainda não conectou o Google Drive.'}</Body>
            {isAdmin ? <Button label="Conectar Google Drive" icon="drive" onPress={connectDrive} /> : null}
          </>
        )}
        {error ? <Body style={{ color: c.danger, marginTop: 10 }}>{error}</Body> : null}
      </Card>

      <H2>Filhos</H2>
      {kids.map((k, i) => (
        <Card key={k.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: CHILD_COLORS[i % CHILD_COLORS.length] }} />
          <View style={{ flex: 1 }}>
            <Body style={{ fontWeight: '800' }}>{k.name}</Body>
            <Small>{ageLabel(parseDay(k.birthDate), parseDay(k.dueDate), new Date())}</Small>
          </View>
        </Card>
      ))}
      {isAdmin ? <Button label="Adicionar filho" kind="soft" icon="plus" onPress={() => router.push('/filho-novo')} /> : null}

      {isAdmin && requests.length ? (
        <>
          <H2>Pedidos para entrar ({requests.length})</H2>
          {requests.map((m) => (
            <Card key={m.userId} style={{ backgroundColor: c.warn, gap: 10 }}>
              <Body><Body style={{ fontWeight: '800' }}>{m.name}</Body> pediu para entrar · {timeAgo(m.requestedAt)}</Body>
              <Row>
                <Button label="Aprovar" icon="check" onPress={async () => {
                  await backend.updateMember(family.id, m.userId, { status: 'active', ...NEW_MEMBER_PERMS }).catch((e) => setError(friendlyError(e)));
                  load();
                }} />
                <Button label="Escolher permissões" kind="soft" onPress={() => router.push(`/pessoa/${m.userId}`)} />
                <Button label="Recusar" kind="danger" onPress={async () => { await backend.rejectRequest(family.id, m.userId).catch((e) => setError(friendlyError(e))); load(); }} />
              </Row>
              <Small>“Aprovar” libera ver, curtir e comentar. Dá para mudar depois.</Small>
            </Card>
          ))}
        </>
      ) : null}

      <H2>Pessoas</H2>
      {active.map((m) => (
        <Pressable key={m.userId} accessibilityRole="button" accessibilityLabel={`${m.name}, ${m.relation ? m.relation + ', ' : ''}${ROLE[m.role]}`} onPress={() => router.push(`/pessoa/${m.userId}`)}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.rose, alignItems: 'center', justifyContent: 'center' }}>
              <Body style={{ fontWeight: '800' }}>{m.name.slice(0, 1).toUpperCase()}</Body>
            </View>
            <View style={{ flex: 1 }}>
              <Body style={{ fontWeight: '700' }}>{m.name}{m.userId === session?.userId ? ' (você)' : ''}</Body>
              <Small>{[m.relation, ROLE[m.role]].filter(Boolean).join(' · ')}</Small>
            </View>
            <View style={{ transform: [{ rotate: '180deg' }] }}><Icon name="back" color={c.mut} size={20} /></View>
          </Card>
        </Pressable>
      ))}
      {isAdmin ? <Button label="Convidar pessoas" icon="link" onPress={() => router.push('/convidar')} /> : null}

      <H2>Avisos</H2>
      <Button label="Avisos e notificações" kind="soft" icon="bell" onPress={() => router.push('/avisos')} />

      <H2>Conta</H2>
      <Row>
        <Button label="Sair" kind="soft" onPress={() => backend.signOut()} />
        {demoBackend ? <Button label="Carregar fotos de exemplo" kind="soft" onPress={() => demoBackend?.seed()} /> : null}
      </Row>
      {backend.demo ? <Small style={{ marginTop: 12 }}>Demonstração: os dados ficam só neste aparelho. “Sair” apaga tudo.</Small> : null}
    </Screen>
  );
}
