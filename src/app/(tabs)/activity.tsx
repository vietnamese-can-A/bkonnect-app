import { useState, useCallback } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Screen, Button, T, s, Notice } from '@/components/ui';
import { ItemCard, showItem } from '@/components/item-card';
import { useAppState } from '@/features/app-state/app-state-context';
import { statusLabel } from '@/features/app-state/workflow';
export default function Activity() {
  const { currentUser, items, claims, activity } = useAppState();
  const [error, fail] = useState('');
  const own = items.filter((i) => i.finderId === currentUser.id);
  const list = claims.filter((x) => x.by === currentUser.id || own.some((i) => i.id === x.itemId));
  async function refresh() {
    try {
      await activity();
      fail('');
    } catch (e) {
      fail((e as Error).message);
    }
  }
  useFocusEffect(
    useCallback(() => {
      void activity()
        .then(() => fail(''))
        .catch((e) => fail(e.message));
    }, [activity]),
  );
  return (
    <Screen title="Hoạt động của tôi" scrollKey={currentUser.id}>
      <T b size={20}>
        {currentUser.name}
      </T>
      {!!error && <Notice error>{error}</Notice>}
      <Button kind="outline" label="Tải lại hoạt động" onPress={refresh} />
      <Button
        label="Gợi ý cho bài báo mất"
        kind="outline"
        onPress={() => router.push('/matches')}
      />
      <T b size={17}>
        Yêu cầu nhận đồ
      </T>
      {!list.length && <Notice>Chưa có yêu cầu nào.</Notice>}
      {list.map((x) => (
        <View key={x.id} style={s.card}>
          <T b>{items.find((i) => i.id === x.itemId)?.title}</T>
          <T>{statusLabel(x)}</T>
          <Button
            label={
              x.status === 'accepted'
                ? 'Nhắn tin và bàn giao'
                : x.by === currentUser.id
                  ? 'Theo dõi yêu cầu'
                  : 'Xem yêu cầu'
            }
            onPress={() =>
              x.status === 'accepted'
                ? router.push({ pathname: '/handover/[id]', params: { id: x.id } })
                : showItem(x.itemId)
            }
          />
        </View>
      ))}
      <T b size={17}>
        Bài đăng của tôi ({own.length})
      </T>
      {!own.length && <Button label="Đăng tin" onPress={() => router.navigate('/create')} />}
      {own.map((i) => (
        <ItemCard item={i} key={i.id} />
      ))}
    </Screen>
  );
}
