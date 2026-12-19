import { Stack } from 'expo-router';
import { ActivityIndicator, StatusBar, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { colors } from '@/constants/theme';
import { ActivityProvider, AuthProvider, useAuth } from '@/features/app-state/app-state-context';

function Navigation() {
  const { user, initializing, restoreError, retry, logout } = useAuth();
  if (initializing || restoreError) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.backgroundCool, justifyContent: 'center', padding: 32, gap: 18 }}>
        {initializing ? <ActivityIndicator size="large" color={colors.indigo} /> : <>
          <Text accessibilityRole="alert">{restoreError}</Text>
          <PrimaryButton label="Thử kết nối lại" onPress={retry} />
          <PrimaryButton label="Xóa phiên trên máy và đăng nhập lại" tone="secondary" onPress={() => void logout()} />
        </>}
      </View>
    );
  }
  const routes = (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!!user}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="found/[id]" />
        <Stack.Screen name="matches/index" />
      </Stack.Protected>
      <Stack.Protected guard={!user}>
        <Stack.Screen name="login" />
      </Stack.Protected>
    </Stack>
  );
  return user ? <ActivityProvider key={user.id} user={user}>{routes}</ActivityProvider> : routes;
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar barStyle="light-content" backgroundColor={colors.indigo} />
      <Navigation />
    </AuthProvider>
  );
}
