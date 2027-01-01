import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChildPicker } from '../../components/ChildPicker';
import { type as T, useTheme } from '../../components/theme';
import { Body, Button, Card, H2, Notice, Photo, Progress, Row, Screen, Small, Title } from '../../components/ui';
import { queue } from '../../lib/queue';
import { useApp } from '../../lib/store';
import { progressOf, summarize, type QueueItem } from '../../lib/uploadQueue';

const STATUS: Record<QueueItem['state'], string> = {
  queued: 'Na fila',
  preparing: 'Preparando…',
  uploading: 'Enviando…',
  done: 'Enviada',
  duplicate: 'Já estava no álbum',
  error: 'Sem conexão, tentando de novo',
  failed: 'Não foi possível enviar',
};

export default function Adicionar() {
  const { family, children: kids, childId, uploads } = useApp();
  const router = useRouter();
  const { c } = useTheme();
  const [picked, setSelected] = useState<string[] | null>(null);
  const [paused, setPaused] = useState(queue.paused);
  const fallback = childId ?? kids[0]?.id;
  const selected = picked ?? (fallback ? [fallback] : []);

  if (!family) return null;
  const sum = summarize(uploads, paused);
  const isAdmin = family.role !== 'family';

  async function pick() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 0, exif: true, quality: 1 });
    if (r.canceled || !r.assets.length) return;
    await queue.add(family!.id, selected, r.assets.map((a) => ({ uri: a.uri, fileName: a.fileName, mimeType: a.mimeType, exif: a.exif, lastModified: a.file?.lastModified ?? null })));
  }

  return (
    <Screen>
      <Title sub="Escolha várias de uma vez. O envio continua mesmo se você sair desta tela.">Adicionar fotos</Title>
      {!family.me.canUpload ? (
        <Notice tone="info">Por enquanto você pode ver, curtir e comentar. Para enviar fotos, peça ao administrador da família para liberar.</Notice>
      ) : !family.driveConnected ? (
        <Notice>
          <Body style={{ marginBottom: 10 }}>{isAdmin ? 'Falta conectar o Google Drive, onde as fotos ficam guardadas.' : 'O administrador ainda não conectou o Google Drive da família.'}</Body>
          {isAdmin ? <Button label="Conectar agora" icon="drive" onPress={() => router.push('/familia')} /> : null}
        </Notice>
      ) : !kids.length ? (
        <Notice><Button label="Cadastrar um filho" onPress={() => router.push('/filho-novo')} /></Notice>
      ) : (
        <Card>
          <Body style={{ fontWeight: '700', marginBottom: 8 }}>Para quem são as fotos?</Body>
          <ChildPicker kids={kids} selected={selected} onChange={setSelected} multi />
          <Small style={{ marginBottom: 14 }}>A data de cada foto vem do próprio arquivo. Dá para corrigir depois, abrindo a foto.{family.role === 'family' && family.me.uploadNeedsApproval ? ' As fotos aparecem para a família depois que o administrador aprovar.' : ''}</Small>
          <Button label="Escolher fotos" icon="plus" disabled={!selected.length} onPress={pick} />
        </Card>
      )}

      {uploads.length ? (
        <>
          <H2>Envios</H2>
          <Card>
            <Body style={{ marginBottom: 8 }}>
              {sum.done} de {sum.total - sum.duplicates} enviadas{sum.duplicates ? ` · ${sum.duplicates} ${sum.duplicates === 1 ? 'repetida pulada' : 'repetidas puladas'}` : ''}{sum.errors ? ` · ${sum.errors} com problema` : ''}
            </Body>
            <Progress value={sum.progress} />
            <Row style={{ marginTop: 12 }}>
              {sum.active ? (
                <Button label={paused ? 'Continuar envio' : 'Pausar envio'} kind="soft" onPress={() => { if (paused) queue.resume(); else queue.pause(); setPaused(!paused); }} />
              ) : null}
              {sum.done + sum.duplicates ? <Button label="Limpar concluídas" kind="soft" onPress={() => queue.clearFinished()} /> : null}
            </Row>
          </Card>
          {sum.duplicates ? <Notice>{`${sum.duplicates} ${sum.duplicates === 1 ? 'foto já estava' : 'fotos já estavam'} no álbum e não ${sum.duplicates === 1 ? 'foi enviada' : 'foram enviadas'} de novo.`}</Notice> : null}
          {[...uploads].reverse().slice(0, 100).map((u) => (
            <View key={u.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: c.card, borderRadius: 16, padding: 10, marginBottom: 8 }}>
              <Photo id={u.id} uri={u.sourceUri} style={{ width: 56, height: 56, borderRadius: 10 }} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text numberOfLines={1} style={{ fontSize: T.body, fontWeight: '700', color: c.ink }}>{u.fileName}</Text>
                <Text style={{ fontSize: T.small, color: u.state === 'failed' ? c.danger : c.mut }}>{u.state === 'failed' && u.error ? u.error : paused && u.state === 'queued' ? 'Pausado' : STATUS[u.state]}</Text>
                {u.state !== 'done' && u.state !== 'duplicate' && u.state !== 'failed' ? <Progress value={progressOf(u)} /> : null}
              </View>
              {u.state === 'failed' || u.state === 'error' ? (
                <Pressable accessibilityRole="button" onPress={() => queue.retry(u.id)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 8 }}>
                  <Text style={{ color: c.coral, fontWeight: '800', fontSize: T.body }}>Tentar</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
