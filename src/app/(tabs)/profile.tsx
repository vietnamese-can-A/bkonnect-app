import { View } from 'react-native';
import { router } from 'expo-router';
import { LogOut } from 'lucide-react-native';
import { Screen, Button, T, s } from '@/components/ui';
import { useAppState } from '@/features/app-state/app-state-context';
import { colors as c } from '@/constants/theme';
export default function Profile() {
  const { currentUser: u, logout, items } = useAppState();
  return (
    <Screen title="Cá nhân">
      <View style={[s.center, { marginVertical: 10 }]}>
        <View style={{ padding: 20, borderRadius: 60, backgroundColor: c.indigo }}>
          <T size={24} b color="white">
            {u.initials}
          </T>
        </View>
        <T size={20} b>
          {u.name}
        </T>
        <T>
          {u.email} · {u.studentId}
        </T>
        {!!u.faculty && <T>{u.faculty}</T>}
      </View>
      <Button
        label={'Bài đăng của tôi (' + items.filter((i) => i.finderId === u.id).length + ')'}
        onPress={() => router.navigate('/activity')}
      />
      <Button kind="danger" label="Đăng xuất" icon={LogOut} onPress={logout} />
    </Screen>
  );
}
