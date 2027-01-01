import * as WebBrowser from 'expo-web-browser';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Platform, View } from 'react-native';
import { CHILD_COLORS, useTheme } from '../../components/theme';
import { Body, Button, Card, H2, Notice, Row, Screen, Small, Title } from '../../components/ui';
import { ageLabel } from '../../lib/age';
import { friendlyError } from '../../lib/backend';
import { config } from '../../lib/config';
import { parseDay } from '../../lib/dates';
import { backend, demoBackend } from '../../lib/index';
import { useApp } from '../../lib/store';
import type { Member } from '../../lib/types';

const ROLE: Record<Member['role'], string> = { admin: 'Administrador', coadmin: 'Coadministrador', family: 'Familiar' };

export default function Familia() {
  const { family, children: kids, refresh, session } = useApp();
  const router = useRouter();
  const { c } = useTheme();
  const [members, setMembers] = useState<Member[]>([]);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (family) backend.members(family.id).then(setMembers).catch(() => undefined);
      refresh();
    }, [family?.id]), // eslint-disable-line react-hooks/exhaustive-deps
  );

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

      <H2>Pessoas</H2>
      {members.map((m) => (
        <Card key={m.userId} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Body style={{ fontWeight: '700' }}>{m.name}{m.userId === session?.userId ? ' (você)' : ''}</Body>
          <Small>{ROLE[m.role]}</Small>
        </Card>
      ))}
      <Notice tone="info">Convites por link, aprovação de pedidos e permissões por pessoa chegam na Fase 2.</Notice>

      <H2>Conta</H2>
      <Row>
        <Button label="Sair" kind="soft" onPress={() => backend.signOut()} />
        {demoBackend ? <Button label="Carregar fotos de exemplo" kind="soft" onPress={() => demoBackend?.seed()} /> : null}
      </Row>
      {backend.demo ? <Small style={{ marginTop: 12 }}>Demonstração: os dados ficam só neste aparelho. “Sair” apaga tudo.</Small> : null}
    </Screen>
  );
}
