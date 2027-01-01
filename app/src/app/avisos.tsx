import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon } from '../components/Icon';
import { useTheme } from '../components/theme';
import { Back, Body, Button, Card, H2, Notice, Screen, Small, Title, Toggle } from '../components/ui';
import { friendlyError } from '../lib/backend';
import { backend } from '../lib/index';
import { enablePush, pushPermission, pushSupported } from '../lib/push';
import { notificationText, timeAgo } from '../lib/social';
import { useApp } from '../lib/store';
import type { AppNotification, NotifyPrefs } from '../lib/types';

const ICON = { new_media: 'plus', comment: 'comment', like: 'heartFill', join_request: 'family', approved: 'check', media_pending: 'bell', media_approved: 'check' } as const;

export default function Avisos() {
  const { family, refresh, refreshNotes } = useApp();
  const router = useRouter();
  const { c } = useTheme();
  const [list, setList] = useState<AppNotification[] | null>(null);
  const [prefs, setPrefs] = useState<NotifyPrefs | null>(family?.prefs ?? null);
  const [push, setPush] = useState<'granted' | 'denied' | 'undetermined'>('denied');
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!family) return;
      let live = true;
      backend.notifications(family.id).then(async (l) => {
        if (!live) return;
        setList(l);
        if (l.some((n) => !n.read)) {
          await backend.markNotificationsRead(family.id).catch(() => undefined);
          refreshNotes();
        }
      }).catch((e) => live && setError(friendlyError(e)));
      pushPermission().then((p) => live && setPush(p));
      return () => {
        live = false;
      };
    }, [family?.id]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!family) return null;

  async function change(p: NotifyPrefs) {
    setPrefs(p);
    try {
      await backend.setNotifyPrefs(family!.id, p);
      refresh();
    } catch (e) {
      setError(friendlyError(e));
    }
  }

  return (
    <Screen>
      <Back />
      <Title sub="O que aconteceu no álbum da família">Avisos</Title>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {list === null ? <Small>Carregando…</Small> : !list.length ? <Card><Body muted>Nenhum aviso por enquanto. Quando alguém enviar fotos, curtir ou comentar, aparece aqui.</Body></Card> : null}
      {list?.map((n) => {
        const t = notificationText(n);
        return (
          <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${t.text}, ${timeAgo(n.createdAt)}${n.read ? '' : ', novo'}`} onPress={() => router.push(t.href as never)}>
            <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: n.read ? c.card : c.rose }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: n.read ? c.rose : c.card, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={ICON[n.kind]} color={c.coral} size={22} />
              </View>
              <View style={{ flex: 1 }}>
                <Body>{t.text}</Body>
                <Small>{timeAgo(n.createdAt)}</Small>
              </View>
            </Card>
          </Pressable>
        );
      })}

      <H2>No celular</H2>
      <Card>
        {!pushSupported ? (
          <Body muted>{backend.demo ? 'Na demonstração e na versão web os avisos aparecem só aqui, dentro do app.' : 'Na versão web os avisos aparecem só aqui. Instale o app no celular para receber notificações.'}</Body>
        ) : push === 'granted' ? (
          <Body>Notificações ligadas neste aparelho.</Body>
        ) : push === 'undetermined' ? (
          <Button label="Receber avisos no celular" icon="bell" onPress={async () => {
            const ok = await enablePush((t, p) => backend.registerPushToken(t, p)).catch(() => false);
            setPush(ok ? 'granted' : await pushPermission());
          }} />
        ) : (
          <Body>As notificações estão desligadas. Para ligar, abra os Ajustes do celular › Aconchego › Notificações.</Body>
        )}
      </Card>
      {prefs ? (
        <Card>
          <Body style={{ fontWeight: '800', marginBottom: 4 }}>Quero ser avisado de</Body>
          <Toggle label="Fotos novas" value={prefs.media} onChange={(v) => change({ ...prefs, media: v })} />
          <Toggle label="Comentários" hint="Nas fotos que você enviou ou comentou" value={prefs.comments} onChange={(v) => change({ ...prefs, comments: v })} />
          <Toggle label="Curtidas" hint="Nas fotos que você enviou" value={prefs.likes} onChange={(v) => change({ ...prefs, likes: v })} />
          <Small style={{ marginTop: 6 }}>Pedidos para entrar e fotos para aprovar sempre avisam os administradores.</Small>
        </Card>
      ) : null}
    </Screen>
  );
}
