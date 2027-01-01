import { Tabs } from 'expo-router/js-tabs';
import { Text, View } from 'react-native';
import { Icon, type IconName } from '../../components/Icon';
import { useTheme } from '../../components/theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Início', icon: 'home' },
  { name: 'linha', title: 'Linha do tempo', icon: 'timeline' },
  { name: 'adicionar', title: 'Adicionar', icon: 'plus' },
  { name: 'calendario', title: 'Calendário', icon: 'calendar' },
  { name: 'familia', title: 'Família', icon: 'family' },
];

export default function TabsLayout() {
  const { c, wide } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarActiveTintColor: c.coral,
        tabBarInactiveTintColor: c.mut,
        tabBarLabelStyle: { fontSize: wide ? 17 : 13, fontWeight: '700' },
        tabBarStyle: { backgroundColor: c.card, borderColor: c.line, ...(wide ? { width: 230, paddingTop: 24 } : { minHeight: 64 }) },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarAccessibilityLabel: t.title,
            // no celular o rótulo pode quebrar em duas linhas ("Linha do / tempo") em vez de ser cortado
            tabBarLabel: ({ color }) => (
              <Text numberOfLines={2} style={{ color: String(color), fontSize: wide ? 17 : 12, fontWeight: '700', textAlign: wide ? 'left' : 'center', lineHeight: wide ? 22 : 14 }}>{t.title}</Text>
            ),
            tabBarIcon: ({ color, focused }) =>
              t.name === 'adicionar' && !wide ? (
                <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.coral, alignItems: 'center', justifyContent: 'center', marginTop: -14, opacity: focused ? 1 : 0.92 }}>
                  <Icon name="plus" color={c.onCoral} />
                </View>
              ) : (
                <Icon name={t.icon} color={String(color)} />
              ),
          }}
        />
      ))}
    </Tabs>
  );
}
