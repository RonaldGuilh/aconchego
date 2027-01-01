import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { Back, Body, Button, Card, Chip, Field, H2, Notice, Row, Screen, Small, Title, Toggle } from '../../components/ui';
import { friendlyError } from '../../lib/backend';
import { formatLong } from '../../lib/dates';
import { backend } from '../../lib/index';
import { canManage, PERM_LABELS, presetOf, PRESETS, ROLE_LABEL } from '../../lib/social';
import { useApp } from '../../lib/store';
import type { Member, Perms } from '../../lib/types';

export default function Pessoa() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { family, session } = useApp();
  const router = useRouter();
  const [m, setM] = useState<Member | null>(null);
  const [relation, setRelation] = useState('');
  const [confirm, setConfirm] = useState<'remove' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(() => {
    if (!family) return;
    backend.members(family.id).then((list) => {
      const x = list.find((p) => p.userId === id) ?? null;
      setM(x);
      setRelation(x?.relation ?? '');
    }).catch((e) => setError(friendlyError(e)));
  }, [family, id]);
  useFocusEffect(load);

  if (!family) return null;
  if (!m) return <Screen><Back /><Small>{error ?? 'Carregando…'}</Small></Screen>;

  const self = m.userId === session?.userId;
  const manage = canManage(family.role, m.role, self);
  const admin = m.role !== 'family';
  const close = () => (router.canGoBack() ? router.back() : router.replace('/familia'));

  async function save(patch: Parameters<typeof backend.updateMember>[2], after?: () => void) {
    setError(null);
    setSaved(false);
    try {
      await backend.updateMember(family!.id, m!.userId, patch);
      setSaved(true);
      if (after) after();
      else load();
    } catch (e) {
      setError(friendlyError(e));
    }
  }
  const setPerm = (k: keyof Perms, v: boolean) => {
    setM({ ...m, perms: { ...m.perms, [k]: v } });
    save({ [k]: v });
  };
  const preset = presetOf(m.perms);

  return (
    <Screen>
      <Back />
      <Title sub={`${m.relation ? `${m.relation} · ` : ''}${m.status === 'pending' ? 'Pediu para entrar' : ROLE_LABEL[m.role]}${self ? ' (você)' : ''}`}>{m.name}</Title>
      {error ? <Notice tone="error">{error}</Notice> : null}

      {m.status === 'pending' && manage ? (
        <Card style={{ gap: 10 }}>
          <Body>{m.name} pediu para entrar em {formatLong(new Date(m.requestedAt))}. Só aprove se você conhece a pessoa.</Body>
          <Body style={{ fontWeight: '800' }}>Ao aprovar, pode:</Body>
          <Row>
            {PRESETS.map((p) => <Chip key={p.key} label={p.label} selected={preset === p.key} onPress={() => setM({ ...m, perms: { ...p.perms } })} />)}
          </Row>
          <Small>{PRESETS.find((p) => p.key === preset)?.hint ?? 'Permissões personalizadas.'}</Small>
          <Row>
            <Button label="Aprovar" icon="check" onPress={() => save({ status: 'active', ...m.perms, relation: relation || null })} />
            <Button label="Recusar" kind="danger" onPress={() => setConfirm('reject')} />
          </Row>
          {confirm === 'reject' ? (
            <Row>
              <Body>Recusar o pedido de {m.name}?</Body>
              <Button label="Sim, recusar" kind="danger" onPress={async () => { await backend.rejectRequest(family.id, m.userId).catch((e) => setError(friendlyError(e))); close(); }} />
            </Row>
          ) : null}
        </Card>
      ) : null}

      {manage ? (
        <>
          <H2>Quem é</H2>
          <Card>
            <Field label="Parentesco (opcional)" value={relation} onChangeText={setRelation} placeholder="Ex.: Avó, Tio, Madrinha" maxLength={40} onBlur={() => m.status !== 'pending' && relation !== (m.relation ?? '') && save({ relation: relation || null })} />
            {family.role === 'admin' && m.status === 'active' ? (
              <>
                <Body style={{ fontWeight: '700', marginBottom: 8 }}>Papel na família</Body>
                <Row>
                  <Chip label="Familiar" selected={m.role === 'family'} onPress={() => save({ role: 'family' })} />
                  <Chip label="Coadministrador" selected={m.role === 'coadmin'} onPress={() => save({ role: 'coadmin' })} />
                </Row>
                <Small style={{ marginTop: 8 }}>Coadministradores aprovam pessoas e fotos, convidam e mudam permissões dos familiares. Só você muda coadministradores.</Small>
              </>
            ) : null}
          </Card>

          {m.status === 'active' ? (
            <>
              <H2>O que pode fazer</H2>
              {admin ? (
                <Card><Body>Coadministradores podem tudo no álbum.</Body></Card>
              ) : (
                <Card>
                  <Row style={{ marginBottom: 8 }}>
                    {PRESETS.map((p) => <Chip key={p.key} label={p.label} selected={preset === p.key} onPress={() => { setM({ ...m, perms: { ...p.perms } }); save({ ...p.perms }); }} />)}
                  </Row>
                  <Small style={{ marginBottom: 6 }}>{PRESETS.find((p) => p.key === preset)?.hint ?? 'Permissões personalizadas.'}</Small>
                  {PERM_LABELS.map((p) => (
                    <Toggle key={p.key} label={p.label} hint={p.hint || undefined} value={m.perms[p.key]} disabled={p.key === 'uploadNeedsApproval' && !m.perms.canUpload} onChange={(v) => setPerm(p.key, v)} />
                  ))}
                  <Small style={{ marginTop: 6 }}>Ver fotos e curtir, todo mundo aprovado pode.</Small>
                </Card>
              )}
              {saved ? <Small>Alterações salvas.</Small> : null}

              <H2>Tirar da família</H2>
              <Card style={{ gap: 10 }}>
                <Body>{m.name} deixa de ver as fotos na hora. As fotos que enviou continuam no álbum.</Body>
                {confirm === 'remove' ? (
                  <Row>
                    <Button label={`Sim, tirar ${m.name.split(' ')[0]}`} kind="danger" onPress={() => save({ status: 'removed' }, close)} />
                    <Button label="Cancelar" kind="soft" onPress={() => setConfirm(null)} />
                  </Row>
                ) : (
                  <Button label="Tirar da família" kind="danger" onPress={() => setConfirm('remove')} />
                )}
              </Card>
            </>
          ) : null}
        </>
      ) : (
        <Card>
          <View style={{ gap: 6 }}>
            {self ? <Body>Estas são as suas permissões nesta família.</Body> : null}
            {m.role === 'family'
              ? PERM_LABELS.filter((p) => p.key !== 'uploadNeedsApproval').map((p) => <Body key={p.key}>{m.perms[p.key] ? '✓' : '✗'} {p.label}</Body>)
              : <Body>{ROLE_LABEL[m.role]}: pode tudo no álbum.</Body>}
          </View>
        </Card>
      )}
    </Screen>
  );
}
