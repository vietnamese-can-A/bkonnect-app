import { View } from 'react-native';
import { Screen, goBack, T, s, Notice } from '@/components/ui';
import { ItemCard } from '@/components/item-card';
import { useAppState } from '@/features/app-state/app-state-context';
import { busy, open, suggestions } from '@/features/app-state/workflow';
export default function Matches() {
  const board = useAppState();
  const reports = board.items.filter(
    (i) => i.lost && open(i) && !busy(board, i.id) && board.currentUser.id === i.finderId,
  );
  return (
    <Screen title="Gợi ý đồ nhặt được" back={goBack}>
      <Notice>
        {reports.length
          ? 'Điểm khớp dựa trên loại đồ, màu, tên, địa điểm và thời gian. Cần xác minh trước khi nhận.'
          : 'Bạn chưa có bài báo mất đang tìm.'}
      </Notice>
      {reports.map((r) => {
        const found = suggestions(r, board.items);
        return (
          <View key={r.id} style={s.group}>
            <T b size={18}>
              {r.title}
            </T>
            {!found.length && <T>Chưa có gợi ý phù hợp.</T>}
            {found.map((m) => (
              <View key={m.item.id} style={s.group}>
                <T>
                  {m.score}/10 · {m.reasons.join(' · ')}
                </T>
                <ItemCard item={m.item} reportId={r.id} />
              </View>
            ))}
          </View>
        );
      })}
    </Screen>
  );
}
