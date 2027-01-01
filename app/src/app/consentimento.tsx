import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../components/Icon';
import { type as T, useTheme } from '../components/theme';
import { Body, Button, Card, Field, H2, Screen, Title } from '../components/ui';
import { friendlyError } from '../lib/backend';
import { backend } from '../lib/index';
import { useApp } from '../lib/store';

const POINTS = [
  'As fotos e vídeos ficam numa pasta do Google Drive do administrador da família, sem compartilhamento público.',
  'Só pessoas aprovadas pelo administrador veem o conteúdo. Não há anúncios, perfis públicos nem busca de pessoas.',
  'A localização (GPS) é removida das cópias mostradas no app.',
  'Você pode exportar todos os dados ou excluir a conta a qualquer momento.',
];

export default function Consentimento() {
  const { c } = useTheme();
  const { refresh } = useApp();
  const [name, setName] = useState('');
  const [ok, setOk] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Screen>
      <View style={{ maxWidth: 620, width: '100%', alignSelf: 'center' }}>
        <Title sub="Antes de começar, combine com a gente como as fotos das crianças são cuidadas.">Privacidade</Title>
        <Card>{POINTS.map((p) => <Body key={p} style={{ marginBottom: 10 }}>• {p}</Body>)}</Card>
        <H2>Como você quer ser chamado?</H2>
        <Field label="Seu nome" value={name} onChangeText={setName} placeholder="Ex.: Ana" autoComplete="name" />
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ok }} onPress={() => setOk(!ok)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 56, marginBottom: 16 }}>
          <View style={{ width: 32, height: 32, borderRadius: 8, borderWidth: 2, borderColor: ok ? c.coral : c.mut, backgroundColor: ok ? c.coral : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {ok ? <Icon name="check" color={c.onCoral} size={22} /> : null}
          </View>
          <Text style={{ flex: 1, fontSize: T.body, color: c.ink }}>Sou responsável pelas crianças e autorizo guardar as fotos delas no app (LGPD).</Text>
        </Pressable>
        {error ? <Body style={{ color: c.danger, marginBottom: 10 }}>{error}</Body> : null}
        <Button
          label="Concordo e continuar"
          disabled={!ok || !name.trim()}
          onPress={async () => {
            try {
              await backend.acceptConsent(name.trim());
              await refresh();
            } catch (e) {
              setError(friendlyError(e));
            }
          }}
        />
      </View>
    </Screen>
  );
}
