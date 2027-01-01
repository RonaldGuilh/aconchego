import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Body, Button, Card, Notice, Screen, Small, Title } from '../../components/ui';
import { friendlyError } from '../../lib/backend';
import { backend } from '../../lib/index';
import { clearPendingInvite, savePendingInvite } from '../../lib/pendingInvite';
import { useApp } from '../../lib/store';
import type { InvitePreview } from '../../lib/types';

const WHY = { not_found: 'Este link de convite não existe. Confira se copiou o link inteiro.', revoked: 'Este convite foi cancelado por quem enviou.', expired: 'Este convite venceu.', used_up: 'Este convite já foi usado pelo número máximo de pessoas.' };

export default function Convite() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { session, consent, family, refresh } = useApp();
  const router = useRouter();
  const [p, setP] = useState<InvitePreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    backend.invitePreview(token).then((x) => live && setP(x)).catch((e) => live && setError(friendlyError(e)));
    return () => {
      live = false;
    };
  }, [token]);

  async function ask() {
    setError(null);
    try {
      await backend.acceptInvite(token);
      await clearPendingInvite();
      await refresh();
      router.replace('/');
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  return (
    <Screen>
      <View style={{ maxWidth: 560, width: '100%', alignSelf: 'center', paddingTop: 24 }}>
        {!p ? (
          <Small>{error ?? 'Abrindo o convite…'}</Small>
        ) : !p.valid ? (
          <>
            <Title>Convite inválido</Title>
            <Notice>{WHY[p.reason]}</Notice>
            <Body>Peça um link novo a quem convidou você.</Body>
            <Button label="Ir para o início" kind="soft" onPress={async () => { await clearPendingInvite(); router.replace('/'); }} style={{ marginTop: 16 }} />
          </>
        ) : (
          <>
            <Title sub={`${p.invitedBy} convidou você para ver as fotos da família no Aconchego, um álbum privado.`}>{p.familyName}</Title>
            {error ? <Notice tone="error">{error}</Notice> : null}
            <Card style={{ gap: 12 }}>
              {family ? (
                <>
                  <Body>Você já faz parte de uma família neste aparelho ({family.name}).</Body>
                  <Button label="Ir para o álbum" onPress={() => router.replace('/')} />
                </>
              ) : !session ? (
                <>
                  <Body>Primeiro, entre com o seu e-mail. Depois você pede para entrar e alguém da família aprova.</Body>
                  <Button label="Entrar com e-mail" onPress={async () => { await savePendingInvite(token); router.replace('/entrar'); }} />
                </>
              ) : !consent ? (
                <>
                  <Body>Falta só aceitar a política de privacidade.</Body>
                  <Button label="Continuar" onPress={async () => { await savePendingInvite(token); router.replace('/consentimento'); }} />
                </>
              ) : (
                <>
                  <Body>Ao pedir, {p.invitedBy} ou outro administrador da família recebe um aviso para aprovar você.</Body>
                  <Button label="Pedir para entrar" onPress={ask} />
                </>
              )}
            </Card>
            <Small>Só quem for aprovado vê as fotos. Ninguém de fora da família encontra o álbum.</Small>
          </>
        )}
      </View>
    </Screen>
  );
}
