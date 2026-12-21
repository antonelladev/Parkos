import { Mode, useMode } from '../../src/Mode';
import { Tabs } from 'expo-router';
import { T, useColors } from '../../src/ui';
export const unstable_settings = { initialRouteName: 'search' };
export default function Navigation() {
  return (
    <Mode>
      <NavigationTabs />
    </Mode>
  );
}
function NavigationTabs() {
  const { owner, count } = useMode();
  const t = useColors();
  return (
    <Tabs
      key={String(owner)}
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
        ['requests', 'Solicitudes', '▤'],
        ['spaces', 'Espacios', '⌂'],
        ['earnings', 'Ganancias', '▥'],
        ['account', 'Cuenta', '◎'],
      ].map(([name, title, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            href:
              name === 'account' ||
              owner === ['requests', 'spaces', 'earnings'].includes(name)
                ? undefined
                : null,
            tabBarBadge: name === 'requests' && count ? count : undefined,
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
