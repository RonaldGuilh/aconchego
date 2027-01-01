import { useRouter } from 'expo-router';
import { ChildForm } from '../components/ChildForm';
import { Button, Card, Screen, Title } from '../components/ui';
import { backend } from '../lib/index';
import { useApp } from '../lib/store';

export default function FilhoNovo() {
  const { family, refresh } = useApp();
  const router = useRouter();
  return (
    <Screen>
      <Title sub="Um álbum novo, com a idade calculada pela data de nascimento.">Adicionar filho</Title>
      <Card>
        <ChildForm
          submitLabel="Salvar"
          onSubmit={async (c) => {
            await backend.addChild(family!.id, c);
            await refresh();
            router.back();
          }}
        />
      </Card>
      <Button label="Cancelar" kind="soft" onPress={() => router.back()} />
    </Screen>
  );
}
