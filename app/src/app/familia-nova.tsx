import { useState } from 'react';
import { View } from 'react-native';
import { ChildForm } from '../components/ChildForm';
import { Body, Button, Card, Field, H2, Screen, Title } from '../components/ui';
import { friendlyError } from '../lib/backend';
import { backend } from '../lib/index';
import { useApp } from '../lib/store';

export default function FamiliaNova() {
  const { refresh } = useApp();
  const [name, setName] = useState('');
  const [familyId, setFamilyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <Screen>
      <View style={{ maxWidth: 620, width: '100%', alignSelf: 'center' }}>
        <Title sub={familyId ? 'Agora o primeiro filho. Depois dá para adicionar outros.' : 'Você será o administrador: decide quem entra e o que cada pessoa pode fazer.'}>
          {familyId ? 'Quem é o bebê?' : 'Criar a família'}
        </Title>
        {!familyId ? (
          <>
            <Field label="Nome da família" value={name} onChangeText={setName} placeholder="Ex.: Família Souza" error={error} />
            <Button
              label="Continuar"
              disabled={!name.trim()}
              onPress={async () => {
                try {
                  setFamilyId(await backend.createFamily(name.trim()));
                } catch (e) {
                  setError(friendlyError(e));
                }
              }}
            />
          </>
        ) : (
          <Card>
            <ChildForm
              submitLabel="Criar álbum"
              onSubmit={async (c) => {
                await backend.addChild(familyId, c);
                await refresh();
              }}
            />
          </Card>
        )}
        <H2>Como funciona</H2>
        <Body muted>Cada filho tem o seu álbum, e uma foto pode estar em mais de um. As fotos são organizadas sozinhas pela data em que foram tiradas, com a idade do bebê naquele dia.</Body>
      </View>
    </Screen>
  );
}
