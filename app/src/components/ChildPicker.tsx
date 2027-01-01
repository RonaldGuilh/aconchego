import { ScrollView } from 'react-native';
import { Chip } from './ui';
import { CHILD_COLORS } from './theme';
import type { Child } from '../lib/types';

/** Escolha de filho (um) ou de filhos (vários, no envio). */
export function ChildPicker({ kids, selected, onChange, multi }: { kids: Child[]; selected: string[]; onChange: (ids: string[]) => void; multi?: boolean }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }} style={{ marginBottom: 14, flexGrow: 0 }}>
      {kids.map((k, i) => {
        const on = selected.includes(k.id);
        return (
          <Chip
            key={k.id}
            label={k.name}
            color={CHILD_COLORS[i % CHILD_COLORS.length]}
            selected={on}
            onPress={() => onChange(multi ? (on ? selected.filter((x) => x !== k.id) : [...selected, k.id]) : [k.id])}
          />
        );
      })}
    </ScrollView>
  );
}
