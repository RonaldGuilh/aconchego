import { View } from 'react-native';
import { Body, Button, Card, Notice, Row, Screen, Small, Title } from '../components/ui';
import { formatLong } from '../lib/dates';
import { backend, demoBackend } from '../lib/index';
import { useApp } from '../lib/store';

export default function Aguardando() {
  const { pending, refresh } = useApp();
  const req = pending[0];
  return (
    <Screen>
      <View style={{ maxWidth: 560, width: '100%', alignSelf: 'center', paddingTop: 24 }}>
        <Title sub="Pedido enviado. Assim que aprovarem, as fotos aparecem aqui.">Quase lá!</Title>
        {req ? (
          <Card style={{ gap: 8 }}>
            <Body>Você pediu para entrar em <Body style={{ fontWeight: '800' }}>{req.familyName}</Body> em {formatLong(new Date(req.requestedAt))}.</Body>
            <Small>O administrador da família já recebeu um aviso. Se demorar, avise por mensagem que você pediu.</Small>
          </Card>
        ) : null}
        <Row>
          <Button label="Ver se já aprovaram" onPress={refresh} />
          {req ? <Button label="Cancelar pedido" kind="soft" onPress={async () => { await backend.cancelRequest(req.familyId); await refresh(); }} /> : null}
        </Row>
        {demoBackend ? (
          <Notice tone="info">
            <Body style={{ marginBottom: 10 }}>Na demonstração não existe outro administrador. Simule a aprovação para ver o álbum como um familiar vê.</Body>
            <Button label="Simular aprovação" onPress={() => demoBackend?.simulateApproval()} />
          </Notice>
        ) : null}
        <Button label="Sair" kind="soft" onPress={() => backend.signOut()} style={{ marginTop: 24, alignSelf: 'flex-start' }} />
      </View>
    </Screen>
  );
}
