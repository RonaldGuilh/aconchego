import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactElement } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { type as T, useTheme } from './theme';
import { Photo } from './ui';
import type { Section } from '../lib/timeline';
import type { Media } from '../lib/types';

type Row = { key: string; header?: Section; items?: Media[] };
const GAP = 6;

/** Grade de fotos com cabeçalho por data (virtualizada: aguenta milhares de fotos). */
export function PhotoGrid({ sections, header, empty }: { sections: Section[]; header?: ReactElement; empty?: ReactElement }) {
  const { c, cols, wide } = useTheme();
  const router = useRouter();
  const [w, setW] = useState(0);
  const pad = wide ? 28 : 18;
  const size = w ? Math.floor((Math.min(w, 1100) - pad * 2 - GAP * (cols - 1)) / cols) : 0;

  const rows = useMemo(() => {
    const out: Row[] = [];
    for (const s of sections) {
      out.push({ key: `h-${s.key}`, header: s });
      for (let i = 0; i < s.items.length; i += cols) out.push({ key: `r-${s.key}-${i}`, items: s.items.slice(i, i + cols) });
    }
    return out;
  }, [sections, cols]);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? (
        <FlatList
          data={rows}
          keyExtractor={(r) => r.key}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          contentContainerStyle={{ paddingHorizontal: pad, paddingBottom: 40, width: '100%', maxWidth: 1100, alignSelf: 'center' }}
          initialNumToRender={12}
          windowSize={7}
          renderItem={({ item: r }) =>
            r.header ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginTop: 18, marginBottom: 8 }}>
                <Text accessibilityRole="header" style={{ fontSize: T.body, fontWeight: '800', color: c.ink }}>{r.header.title}</Text>
                {r.header.subtitle ? <Text style={{ fontSize: T.small, color: c.mut }}>{r.header.subtitle}</Text> : null}
              </View>
            ) : (
              <View style={{ flexDirection: 'row', gap: GAP, marginBottom: GAP }}>
                {r.items!.map((m) => (
                  <Pressable key={m.id} accessibilityRole="imagebutton" accessibilityLabel={`Foto de ${new Date(m.takenAt).toLocaleDateString('pt-BR')}`} onPress={() => router.push(`/foto/${m.id}`)}>
                    <Photo id={m.id} style={{ width: size, height: size, borderRadius: 12 }} />
                    {m.status === 'pending_approval' ? <View style={{ position: 'absolute', left: 6, bottom: 6, backgroundColor: 'rgba(0,0,0,.55)', borderRadius: 8, paddingHorizontal: 6 }}><Text style={{ color: '#fff', fontSize: 13 }}>aguardando</Text></View> : null}
                  </Pressable>
                ))}
              </View>
            )
          }
        />
      ) : null}
    </View>
  );
}
