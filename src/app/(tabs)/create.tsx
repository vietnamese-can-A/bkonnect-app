import { router } from 'expo-router';
import { Search, PackageCheck } from 'lucide-react-native';
import { View } from 'react-native';
import { Screen, Section, T, s, Button } from '@/components/ui';
export default function Create() {
  return (
    <Screen title="Đăng tin">
      <T b size={21}>
        Bạn muốn đăng tin gì?
      </T>
      <View style={s.card}>
        <Section icon={PackageCheck} title="Nhặt được đồ" />
        <T>Đăng đặc điểm chung và địa điểm nhặt để tìm đúng chủ sở hữu.</T>
        <Button label="Báo nhặt được đồ" onPress={() => router.push('/report?kind=found')} />
      </View>
      <View style={s.card}>
        <Section icon={Search} title="Thất lạc đồ" />
        <T>Ghi lại khu vực đã đi qua để xem các bài nhặt được phù hợp.</T>
        <Button label="Báo mất đồ" onPress={() => router.push('/report?kind=lost')} />
      </View>
    </Screen>
  );
}
