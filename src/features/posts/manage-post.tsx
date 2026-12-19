import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { colors } from '@/constants/theme';
import { useAppState } from '@/features/app-state/app-state-context';
import { apiFetch } from '@/services/apiService';

export function ManagePost({ type, id }: { type: 'LOST' | 'FOUND'; id: string }) {
  const { claims, refreshActivities } = useAppState();
  const [confirm, setConfirm] = useState<'close' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const held = claims.some(c => c.status === 'ACCEPTED' &&
    (type === 'FOUND' ? c.foundPostId === id : c.lostPostId === id));
  if (held) return <Text style={{color:colors.warning}}>Đang bàn giao · Xem mục Yêu cầu</Text>;

  async function change() {
    if (busy || !confirm) return;
    setBusy(true);
    const path = (type === 'FOUND' ? '/items/' : '/lost-posts/') + id;
    const response = confirm === 'close'
      ? await apiFetch(path + '/close', { method: 'POST' })
      : await apiFetch(path, { method: 'DELETE' });
    if (response.success) await refreshActivities();
    else setError(response.message || 'Không thể cập nhật bài.');
    setBusy(false);
    setConfirm(null);
  }

  function action(label:string, onPress:()=>void, danger = false) {
    return <Pressable accessibilityRole="button" disabled={busy} onPress={onPress}>
      <Text style={{color: danger ? colors.danger : colors.indigo, fontSize:13, fontWeight:'700', padding:12}}>{label}</Text>
    </Pressable>;
  }
  return (
    <View style={{ gap: 6 }}>
      {!!error && <Text accessibilityRole="alert" style={{ color: colors.danger }}>{error}</Text>}
      {!!confirm && <Text>Bạn muốn {confirm === 'close' ? 'đóng' : 'xóa'} bài này? Yêu cầu đang chờ sẽ bị từ chối. Không thể hoàn tác.</Text>}
      <View style={{flexDirection:'row',justifyContent:'space-around'}}>
        {confirm ? <>
          {action('Hủy', () => setConfirm(null))}
          {action(busy ? 'Đang lưu…' : confirm === 'close' ? 'Xác nhận đóng' : 'Xác nhận xóa', change, true)}
        </> : <>
          {action('Chỉnh sửa', () => router.push({ pathname: '/(tabs)/create', params: { type, editId: id } }))}
          {action('Đóng bài', () => setConfirm('close'))}
          {action('Xóa', () => setConfirm('delete'), true)}
        </>}
      </View>
    </View>
  );
}
