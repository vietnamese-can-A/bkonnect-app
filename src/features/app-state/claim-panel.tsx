import { router } from 'expo-router';
import { review } from '@/api/handover';
import { useState } from 'react';
import { View, Image } from 'react-native';
import { MessageCircle, ShieldCheck } from 'lucide-react-native';
import { Button, T, Notice, s, Section } from '@/components/ui';
import { useAppState } from './app-state-context';
import { busy, statusLabel, type Claim, type Item } from './workflow';
import { colors as c } from '@/constants/theme';
export function ClaimPanel({ item, claim: x }: { item: Item; claim: Claim }) {
  const board = useAppState(),
    { currentUser: user, syncClaim, getUser } = board;
  const [saving, save] = useState(false),
    [error, fail] = useState('');
  async function decide(decision: 'accept' | 'reject') {
    if (saving) return;
    save(true);
    fail('');
    try {
      syncClaim(await review(x.id, decision));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      save(false);
    }
  }
  const finder = user.id === item.finderId,
    other = getUser(finder ? x.by : item.finderId);
  if (!finder && x.by !== user.id) return null;
  const locked = busy(board, item.id) || !!(x.reportId && busy(board, x.reportId));

  const active = x.status === 'accepted';
  return (
    <View style={s.card}>
      <T
        b
        color={x.status === 'rejected' ? c.danger : x.status === 'done' ? c.success : c.indigo}
        size={16}
      >
        {statusLabel(x)}
      </T>
      {finder && <T b>Người yêu cầu · {x.requesterName || other?.name || 'Sinh viên HCMUT'}</T>}
      {x.status === 'pending' &&
        (locked ? (
          <Notice warn>Yêu cầu tạm khóa khi có một phiên bàn giao khác.</Notice>
        ) : finder ? (
          <>
            <Section title="Duyệt bằng chứng riêng" icon={ShieldCheck} />
            <Notice warn>Chỉ bạn xem được bằng chứng này. Không đăng lại lên bài công khai.</Notice>
            <T>{x.note}</T>
            {x.image && <Image style={s.hero} resizeMode="contain" source={{ uri: x.image }} />}
            <Button label="Chấp nhận yêu cầu" disabled={saving} onPress={() => decide('accept')} />
            <Button
              label="Từ chối"
              kind="outline"
              disabled={saving}
              onPress={() => decide('reject')}
            />
          </>
        ) : (
          <Notice>Đã gửi yêu cầu. Thông tin liên hệ sẽ hiện sau khi người nhặt chấp nhận.</Notice>
        ))}
      {!!error && <Notice error>{error}</Notice>}
      {active && (
        <Button
          icon={MessageCircle}
          label="Nhắn tin và bàn giao"
          onPress={() => router.push({ pathname: '/handover/[id]', params: { id: x.id } })}
        />
      )}
      {x.status === 'cancelled' && (
        <T>Liên hệ đã ẩn. Bạn có thể gửi lại yêu cầu khi bài đang mở.</T>
      )}
      {x.status === 'done' && (
        <Notice>Cả hai bên đã xác nhận. Vật phẩm đã được trả về đúng chủ.</Notice>
      )}
    </View>
  );
}
