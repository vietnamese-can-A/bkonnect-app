import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tabs } from 'expo-router';
import { House, CirclePlus, ClipboardList, UserRound } from 'lucide-react-native';
import { colors } from '@/constants/theme';
export default function Layout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.indigo,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontFamily: 'BKBold', fontSize: 11, lineHeight: 17 },
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          height: 64 + bottom,
          paddingBottom: bottom + 6,
          paddingTop: 4,
          borderTopColor: colors.border,
        },
      }}
    >
      {(
        [
          ['index', 'Trang chủ', House],
          ['create', 'Đăng tin', CirclePlus],
          ['activity', 'Hoạt động', ClipboardList],
          ['profile', 'Cá nhân', UserRound],
        ] as const
      ).map(([name, title, Icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{ title, tabBarIcon: ({ color }) => <Icon color={color} size={21} /> }}
        />
      ))}
      <Tabs.Screen name="lost" options={{ href: null }} />
    </Tabs>
  );
}
