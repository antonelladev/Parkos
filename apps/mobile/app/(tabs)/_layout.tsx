import { Tabs } from 'expo-router';
import { T, useColors } from '../../src/ui';
export const unstable_settings = { initialRouteName: 'search' };
export default function Navigation() {
  const t = useColors();
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: t.surface,
          borderTopColor: t.border,
          minHeight: 64,
        },
        tabBarLabelStyle: { fontFamily: 'Inter', fontSize: 14 },
        tabBarActiveTintColor: t['accent-text'],
        tabBarInactiveTintColor: t['text-muted'],
      }}
    >
      {[
        ['search', 'Buscar', '⌕'],
        ['bookings', 'Reservas', '▤'],
        ['account', 'Cuenta', '◎'],
      ].map(([name, title, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarAccessibilityLabel: title,
            tabBarIcon: ({ color }) => (
              <T size={20} color={String(color)}>
                {icon}
              </T>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
