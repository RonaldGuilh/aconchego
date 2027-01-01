import { useMemo } from 'react';
import { View } from 'react-native';
import { ChildPicker } from '../../components/ChildPicker';
import { PhotoGrid } from '../../components/PhotoGrid';
import { useTheme } from '../../components/theme';
import { Body, Card, Notice, Screen, Title } from '../../components/ui';
import { useApp } from '../../lib/store';
import { byMonth, forChild } from '../../lib/timeline';

export default function Linha() {
  const { children: kids, approved: media, childId, setChildId } = useApp();
  const { wide } = useTheme();
  const kid = kids.find((k) => k.id === childId) ?? kids[0];
  const sections = useMemo(() => byMonth(forChild(media, kid?.id ?? null), kid), [media, kid]);
  return (
    <Screen scroll={false} padded={false}>
      <PhotoGrid
        sections={sections}
        header={
          <View style={{ paddingTop: wide ? 28 : 18 }}>
            <Title sub={kid ? `${kid.name}, mês a mês, com a idade ao fim de cada mês` : undefined}>Linha do tempo</Title>
            {kids.length > 1 ? <ChildPicker kids={kids} selected={kid ? [kid.id] : []} onChange={([id]) => setChildId(id)} /> : null}
            <Notice tone="info">Marcos como primeiro sorriso, primeiro dente e primeiros passos chegam na Fase 3.</Notice>
          </View>
        }
        empty={<Card><Body>As fotos aparecem aqui agrupadas por mês assim que forem enviadas.</Body></Card>}
      />
    </Screen>
  );
}
