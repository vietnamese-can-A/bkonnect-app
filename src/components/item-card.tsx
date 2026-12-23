import { Image, View, Pressable } from 'react-native';
import { MapPin, PackageOpen } from 'lucide-react-native';
import { router } from 'expo-router';
import { getFoundPostImageSource } from '@/features/posts/found-post-images';
import { useAppState } from '@/features/app-state/app-state-context';
import { busy, open, type Item } from '@/features/app-state/workflow';
import { formatRelativeTime } from '@/utils/date';
import { colors as c } from '@/constants/theme';
import { s, T, Button } from './ui';
export function showItem(id: string, reportId?: string) {
  router.push({ pathname: '/found/[id]', params: { id, ...(reportId ? { reportId } : {}) } });
}
export function ItemCard({ item: i, reportId }: { item: Item; reportId?: string }) {
  const board = useAppState();
  const mine = i.finderId === board.currentUser.id,
    photo = getFoundPostImageSource(i);
  const status =
    i.localOnly && !i.closed
      ? 'Bản lưu trong phiên'
      : i.closed
        ? 'Đã đóng'
        : !open(i)
          ? 'Đã trao trả'
          : busy(board, i.id)
            ? 'Đang bàn giao'
            : i.lost
              ? 'Đang tìm đồ'
              : /bảo vệ/i.test(i.custody)
                ? 'Bảo vệ đang giữ'
                : i.custody.includes('Đoàn')
                  ? 'Đoàn – Hội đang giữ'
                  : i.custody.startsWith('Đã gửi') || i.custody.startsWith('Đang gửi')
                    ? i.custody
                    : 'Người nhặt đang giữ';
  const claim =
    !mine &&
    !i.lost &&
    open(i) &&
    !busy(board, i.id) &&
    !board.claims.some(
      (o) => o.itemId === i.id && o.by === board.currentUser.id && o.status === 'pending',
    );
  const view = () => showItem(i.id, reportId);
  return (
    <View style={[s.card, { padding: 9, gap: 4 }]}>
      <Pressable
        accessibilityRole="button"
        onPress={view}
        style={[s.row, { alignItems: 'flex-start' }]}
      >
        {photo ? (
          <Image source={photo} style={{ width: 66, height: 66, borderRadius: 7 }} />
        ) : (
          <View
            style={[
              s.center,
              {
                width: 66,
                height: 66,
                backgroundColor: c.blueSoft,
                justifyContent: 'center',
                borderRadius: 7,
              },
            ]}
          >
            <PackageOpen color={c.indigo} />
          </View>
        )}
        <View style={[s.fill, { gap: 3 }]}>
          <T b size={15}>
            {i.title}
          </T>
          <T size={12} color={c.textMuted}>
            {formatRelativeTime(i.createdAt)}
          </T>
          <View style={[s.row, { gap: 3 }]}>
            <MapPin size={14} color={c.indigo} />
            <T size={12} style={s.fill}>
              {[i.building, i.specificLocation || i.campus].filter(Boolean).join(' · ')}
            </T>
          </View>
        </View>
      </Pressable>
      <View style={[s.row, { paddingLeft: 6 }]}>
        <T
          style={s.fill}
          b
          size={12}
          color={i.lost ? c.indigo : status.startsWith('Người') ? c.warning : c.success}
        >
          {status}
        </T>
        <Button
          small
          label={mine ? 'Quản lý' : claim ? 'Nhận lại' : 'Chi tiết'}
          kind={claim ? 'primary' : 'outline'}
          onPress={view}
        />
      </View>
    </View>
  );
}
