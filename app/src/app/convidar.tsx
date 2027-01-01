import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '../components/theme';
import { Back, Body, Button, Card, Field, H2, Notice, Row, Screen, Small, Title } from '../components/ui';
import { friendlyError } from '../lib/backend';
import { formatLong } from '../lib/dates';
import { backend } from '../lib/index';
import { copyText, shareText, webBase } from '../lib/shareLink';
import { inviteMessage, inviteUrl } from '../lib/social';
import { useApp } from '../lib/store';
import type { Invite } from '../lib/types';

export default function Convidar() {
  const { family } = useApp();
  const { c } = useTheme();
  const [label, setLabel] = useState('');
  const [made, setMade] = useState<{ url: string; label: string } | null>(null);
  const [list, setList] = useState<Invite[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    if (family) backend.invites(family.id).then(setList).catch(() => undefined);
  }, [family]);
  useFocusEffect(load);
  if (!family) return null;

  async function create() {
    setError(null);
    setMsg(null);
    try {
      const r = await backend.createInvite(family!.id, label);
      setMade({ url: inviteUrl(r.token, webBase()), label: label.trim() });
      setLabel('');
      load();
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  const active = list.filter((i) => !i.revoked && new Date(i.expiresAt) > new Date() && i.uses < i.maxUses);

  return (
    <Screen>
      <Back />
      <Title sub="Mande o link por WhatsApp ou e-mail. Quem abrir pede para entrar, e você aprova cada pessoa.">Convidar para a família</Title>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!made ? (
        <Card>
          <Field label="Para quem é? (opcional)" value={label} onChangeText={setLabel} placeholder="Ex.: Avós, Tia Carla" maxLength={60} hint="Só para você lembrar. O link vale 7 dias e até 10 pessoas." />
          <Button label="Criar link de convite" icon="link" onPress={create} />
        </Card>
      ) : (
        <Card style={{ gap: 12 }}>
          <Body style={{ fontWeight: '800' }}>Link pronto{made.label ? ` para ${made.label}` : ''}</Body>
          <View style={{ backgroundColor: c.bg, borderRadius: 14, padding: 12, borderWidth: 2, borderColor: c.line }}>
            <Text selectable style={{ color: c.ink, fontSize: 15 }}>{made.url}</Text>
          </View>
          <Row>
            <Button label="Enviar por WhatsApp ou outro app" icon="share" onPress={async () => {
              const r = await shareText(inviteMessage(family.name, made.url, 7), made.url).catch(() => null);
              if (r === 'copied') setMsg('Link copiado. Cole no WhatsApp ou e-mail.');
            }} />
            <Button label="Copiar link" kind="soft" onPress={async () => { await copyText(made.url); setMsg('Link copiado.'); }} />
          </Row>
          {msg ? <Body style={{ color: c.ok }}>{msg}</Body> : null}
          <Small>Por segurança, o link aparece só agora. Se perder, é só criar outro.</Small>
          <Button label="Criar outro link" kind="soft" onPress={() => { setMade(null); setMsg(null); }} />
        </Card>
      )}

      <H2>Links que ainda valem</H2>
      {!active.length ? <Body muted>Nenhum.</Body> : null}
      {active.map((i) => (
        <Card key={i.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Body style={{ fontWeight: '700' }}>{i.label ?? 'Convite'}</Body>
            <Small>Usado {i.uses} de {i.maxUses} · vale até {formatLong(new Date(i.expiresAt))}</Small>
          </View>
          <Button label="Cancelar" kind="danger" onPress={async () => { await backend.revokeInvite(i.id).catch((e) => setError(friendlyError(e))); load(); }} />
        </Card>
      ))}
    </Screen>
  );
}
