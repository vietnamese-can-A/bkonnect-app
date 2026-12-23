import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { Platform, StatusBar, View } from 'react-native';
import { AppStateProvider, useAppState } from '@/features/app-state/app-state-context';
import { colors } from '@/constants/theme';
function RootNavigator() {
  const { isAuthenticated } = useAppState();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'white' } }}>
      <Stack.Protected guard={isAuthenticated}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="found/[id]" />
        <Stack.Screen name="matches/index" />
        <Stack.Screen name="report" />
        <Stack.Screen name="handover/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
}
export default function RootLayout() {
  const [ready, error] = useFonts({
    BK: require('@expo-google-fonts/be-vietnam-pro/400Regular/BeVietnamPro_400Regular.ttf'),
    BKBold: require('@expo-google-fonts/be-vietnam-pro/700Bold/BeVietnamPro_700Bold.ttf'),
  });
  if (!ready && !error) return null;
  return (
    <AppStateProvider>
      <StatusBar barStyle="light-content" />
      <View style={{ flex: 1, backgroundColor: colors.indigoSoft }}>
        <View
          style={{
            flex: 1,
            width: '100%',
            alignSelf: 'center',
            maxWidth: Platform.OS === 'web' ? 560 : undefined,
          }}
        >
          <RootNavigator />
        </View>
      </View>
    </AppStateProvider>
  );
}
