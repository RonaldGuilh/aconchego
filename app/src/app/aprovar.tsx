import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { PhotoGrid } from '../components/PhotoGrid';
import { useTheme } from '../components/theme';
import { Back, Body, Button, Card, Notice, Row, Screen, Title } from '../components/ui';
import { friendlyError } from '../lib/backend';
import { backend } from '../lib/index';
import { useApp } from '../lib/store';
import { byDay } from '../lib/timeline';

export default function Aprovar() {
  const { media, family, refreshMedia, children: kids } = useApp();
  const { wide } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const waiting = useMemo(() => media.filter((m) => m.status === 'pending_approval'), [media]);
  const sections = useMemo(() => byDay(waiting, kids[0]), [waiting, kids]);
  if (!family) return null;

  const all = async (approve: boolean) => {
    setError(null);
    try {
      for (const m of waiting) await backend.reviewMedia(m.id, approve);
      await refreshMedia();
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  const header = (
    <View style={{ paddingTop: wide ? 28 : 18 }}>
      <Back />
      <Title sub="Fotos enviadas pela família só aparecem para todos depois da sua aprovação. Toque numa foto para ver maior.">Aprovar fotos</Title>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {waiting.length > 1 ? (
        <Card>
          <Row>
            <Button label={`Aprovar todas (${waiting.length})`} icon="check" onPress={() => all(true)} />
          </Row>
        </Card>
      ) : null}
    </View>
  );
  return (
    <Screen scroll={false} padded={false}>
      <PhotoGrid sections={sections} header={header} empty={<Card><Body>Nenhuma foto esperando aprovação.</Body></Card>} />
    </Screen>
  );
}
