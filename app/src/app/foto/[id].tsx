import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChildPicker } from '../../components/ChildPicker';
import { type as T, useTheme } from '../../components/theme';
import { Body, Button, Card, Field, Notice, Photo, Row, Small } from '../../components/ui';
import { ageLabel } from '../../lib/age';
import { friendlyError } from '../../lib/backend';
import { formatBr, formatLong, parseBr, parseDay } from '../../lib/dates';
import { backend } from '../../lib/index';
import { canShareOut, saveToDevice, shareOut } from '../../lib/mediaActions';
import { timeAgo } from '../../lib/social';
import { useApp } from '../../lib/store';
import type { Social } from '../../lib/types';
import { signedUrl } from '../../lib/urls';

const SOURCE = { exif: 'data original do arquivo', file: 'data do arquivo (sem EXIF)', manual: 'data corrigida à mão' };

export default function Foto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { media, children: kids, family, session, refreshMedia } = useApp();
  const [social, setSocial] = useState<Social | null>(null);
  const [comment, setComment] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const loadSocial = useCallback(() => {
    if (id) backend.social(id).then(setSocial).catch(() => undefined);
  }, [id]);
  useEffect(loadSocial, [loadSocial]);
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
  const me = session?.userId;
  const admin = family?.role !== 'family';
  const liked = !!social?.likes.some((l) => l.userId === me);
  const fileName = `aconchego-${m.takenAt.slice(0, 10)}-${m.id.slice(0, 6)}.jpg`;
  const socialRun = async (fn: () => Promise<void>) => {
    setError(null);
    try {
      await fn();
      loadSocial();
      refreshMedia();
    } catch (e) {
      setError(friendlyError(e));
    }
  };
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
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: wide ? 28 : 16, gap: 12, maxWidth: 1000, width: '100%', alignSelf: 'center' }}>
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

        {m.status === 'pending_approval' ? (
          admin ? (
            <Card style={{ backgroundColor: c.warn, gap: 10 }}>
              <Body>Esta foto foi enviada pela família e ainda não aparece para os outros.</Body>
              <Row>
                <Button label="Aprovar" icon="check" onPress={() => run(() => backend.reviewMedia(m.id, true))} />
                <Button label="Recusar" kind="danger" onPress={() => run(async () => { await backend.reviewMedia(m.id, false); close(); })} />
              </Row>
            </Card>
          ) : (
            <Notice tone="info">Esperando a aprovação do administrador. Só você a vê por enquanto.</Notice>
          )
        ) : (
          <Card style={{ gap: 12 }}>
            <Row>
              <Button label={liked ? 'Curtiu' : 'Curtir'} kind={liked ? 'primary' : 'soft'} icon={liked ? 'heartFill' : 'heart'}
                accessibilityHint={liked ? 'Toque para desfazer a curtida' : undefined}
                onPress={() => socialRun(() => backend.setLike(m.familyId, m.id, !liked))} />
              {social?.likes.length ? <Small>{likesLine(social.likes.map((l) => (l.userId === me ? 'você' : l.name.split(' ')[0])))}</Small> : null}
            </Row>
            <View style={{ gap: 10 }}>
              {social?.comments.map((cm) => (
                <View key={cm.id} style={{ backgroundColor: c.bg, borderRadius: 14, padding: 12 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Body style={{ fontWeight: '800' }}>{cm.authorId === me ? 'Você' : cm.authorName}</Body>
                    <Small>{timeAgo(cm.createdAt)}</Small>
                  </Row>
                  <Body>{cm.body}</Body>
                  {cm.authorId === me || admin ? (
                    <Pressable accessibilityRole="button" onPress={() => socialRun(() => backend.deleteComment(cm.id))} style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
                      <Small style={{ color: c.danger }}>Apagar comentário</Small>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </View>
            {family?.me.canComment ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                <TextInput
                  accessibilityLabel="Escrever um comentário"
                  placeholder="Escreva um comentário…"
                  placeholderTextColor={c.mut}
                  value={comment}
                  onChangeText={setComment}
                  multiline
                  maxLength={1000}
                  style={{ flex: 1, minHeight: 56, maxHeight: 140, borderRadius: 16, borderWidth: 2, borderColor: c.line, backgroundColor: c.card, color: c.ink, fontSize: T.body, paddingHorizontal: 14, paddingVertical: 14 }}
                />
                <Button label="Enviar" icon="send" disabled={!comment.trim()} onPress={() => socialRun(async () => { await backend.addComment(m.familyId, m.id, comment); setComment(''); })} />
              </View>
            ) : (
              <Small>O administrador não liberou comentários para você.</Small>
            )}
          </Card>
        )}

        {m.status === 'ready' && (family?.me.canDownload || (family?.me.canShare && canShareOut)) ? (
          <Row>
            {family?.me.canDownload ? (
              <Button label="Salvar no aparelho" kind="soft" icon="download" onPress={async () => {
                setNote(null);
                try {
                  const r = await saveToDevice(await need(signedUrl(m.id, 'original')), fileName);
                  setNote(r === 'saved' ? 'Foto salva.' : 'Sem permissão para salvar. Libere o acesso às fotos nos Ajustes do celular.');
                } catch (e) {
                  setError(friendlyError(e));
                }
              }} />
            ) : null}
            {family?.me.canShare && canShareOut ? (
              <Button label="Enviar para alguém" kind="soft" icon="share" onPress={async () => {
                try {
                  await shareOut(await need(signedUrl(m.id, 'display')), fileName);
                } catch (e) {
                  setError(friendlyError(e));
                }
              }} />
            ) : null}
          </Row>
        ) : null}
        {note ? <Small>{note}</Small> : null}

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
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function likesLine(names: string[]) {
  if (names.length === 1) return `${cap(names[0])} curtiu`;
  if (names.length <= 3) return `${cap(names.slice(0, -1).join(', '))} e ${names[names.length - 1]} curtiram`;
  return `${cap(names.slice(0, 2).join(', '))} e mais ${names.length - 2} curtiram`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

async function need(p: Promise<string | null>) {
  const u = await p;
  if (!u) throw new Error('Não foi possível buscar a foto. Tente de novo.');
  return u;
}
