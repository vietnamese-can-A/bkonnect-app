import { useEffect, useState } from 'react';
import {
  View,
  Image,
  Modal,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ShieldCheck, X, MapPin, ClipboardList } from 'lucide-react-native';
import { Button, Chip, Screen, goBack, T, s, Field, Notice, Section } from '@/components/ui';
import { ItemCard, showItem } from '@/components/item-card';
import { useAppState } from '@/features/app-state/app-state-context';
import { busy, open, suggestions, type Item } from '@/features/app-state/workflow';
import { ClaimPanel } from '@/features/app-state/claim-panel';
import { formatDateTime } from '@/utils/date';
import { getFoundPostImageSource } from '@/features/posts/found-post-images';
import { colors as c } from '@/constants/theme';
import { apiFetch } from '@/services/apiService';
import { details } from '@/api/posts';

function RequestSheet({
  item,
  reportId,
  close,
}: {
  item: Item;
  reportId?: string;
  close: () => void;
}) {
  const board = useAppState();
  const [note, type] = useState(''),
    [phone, call] = useState(''),
    [error, fail] = useState(''),
    [loading, load] = useState(false);
  const reports = board.items.filter(
    (r) => r.lost && r.finderId === board.currentUser.id && open(r) && !busy(board, r.id),
  );
  const [linked, link] = useState(reports.find((r) => r.id === reportId)?.id);
  async function send() {
    if (loading) return;
    if (!note.trim()) return fail('Hãy mô tả một đặc điểm riêng của món đồ.');
    if (!/^0\d{9}$/.test(phone)) return fail('Nhập số điện thoại gồm 10 chữ số.');
    load(true);
    try {
      const r = await apiFetch('/items/' + encodeURIComponent(item.id) + '/claim', {
        method: 'POST',
        body: JSON.stringify({ note: note.trim(), contactPhone: phone }),
      });
      if (!r.success) throw Error(r.message || 'Không gửi được yêu cầu.');
      board.act({
        type: 'request',
        claim: {
          id: String(r.data?.claimId ?? r.data?.id ?? 'request-' + Date.now()),
          by: board.currentUser.id,
          itemId: item.id,
          reportId: linked,
          status: 'pending',
          note: note.trim(),
        },
      });
      close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      load(false);
    }
  }
  return (
    <Modal transparent animationType="slide" onRequestClose={() => !loading && close()}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#09203988' }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 560,
            alignSelf: 'center',
            maxHeight: '90%',
            backgroundColor: 'white',
            borderTopLeftRadius: 22,
            borderTopRightRadius: 22,
          }}
        >
          <View
            style={{
              width: 40,
              height: 4,
              borderRadius: 3,
              backgroundColor: c.border,
              margin: 10,
              alignSelf: 'center',
            }}
          />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 16, paddingBottom: 36, gap: 14 }}
          >
            <View style={s.row}>
              <ShieldCheck size={25} color={c.indigo} />
              <View style={s.fill}>
                <T b size={19}>
                  Xác minh chủ sở hữu
                </T>
                <T size={13}>{item.title}</T>
              </View>
              <Pressable disabled={loading} hitSlop={10} accessibilityLabel="Đóng" onPress={close}>
                <X color={c.textMuted} />
              </Pressable>
            </View>
            <Notice warn>
              Chỉ người nhặt được xem bằng chứng. Không gửi mật khẩu hay giấy tờ có dữ liệu nhạy
              cảm.
            </Notice>
            <Field
              multiline
              label="Đặc điểm riêng của món đồ *"
              value={note}
              onChangeText={type}
              placeholder="Ví dụ: Mặt sau có nhãn tên, nắp có một vết xước…"
            />
            {!!reports.length && (
              <>
                <T b>Liên kết bài báo mất của tôi</T>
                {reports.map((r) => (
                  <Chip
                    key={r.id}
                    label={r.title}
                    active={r.id === linked}
                    onPress={() => link(linked === r.id ? undefined : r.id)}
                  />
                ))}
              </>
            )}
            <Field
              label="Số điện thoại liên hệ *"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={call}
            />
            {!!error && <Notice error>{error}</Notice>}
            <Button disabled={loading} label="Gửi yêu cầu nhận lại đồ" onPress={send} />
            <Button disabled={loading} label="Hủy bỏ" onPress={close} kind="link" />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export default function Detail() {
  const { id, reportId } = useLocalSearchParams<{ id: string; reportId?: string }>();
  const board = useAppState(),
    { currentUser, items, claims, act } = board;
  const [sheet, set] = useState(false),
    [closing, ask] = useState(false),
    [remote, show] = useState<Item>(),
    [error, fail] = useState('');
  const local = items.find((i) => i.id === id);
  useEffect(() => {
    if (local?.lost || local?.finderId === currentUser.id) return;
    let active = true;
    details(id)
      .then((i) => {
        if (active) show(i);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [id, local?.lost, local?.finderId, currentUser.id]);
  const i = remote?.id === id ? remote : local;
  if (!i)
    return (
      <Screen title="Chi tiết" back={goBack}>
        <Notice>{error || 'Đang tải…'}</Notice>
      </Screen>
    );
  const mine = i.finderId === currentUser.id,
    photo = getFoundPostImageSource(i),
    related = claims.filter((x) => x.itemId === id && (mine || x.by === currentUser.id));
  const available = open(i) && !busy(board, id),
    matches = i.lost && mine && available ? suggestions(i, items) : [];
  const requests = claims.filter((x) => x.reportId === id && x.by === currentUser.id);
  return (
    <Screen
      title={i.lost ? 'Chi tiết bài báo mất' : 'Chi tiết đồ vật'}
      back={goBack}
      scrollKey={currentUser.id}
    >
      {photo && <Image style={s.hero} source={photo} />}
      <View style={s.group}>
        <T b size={22}>
          {i.title}
        </T>
        <T color={c.indigo} b>
          {i.closed
            ? 'Đã đóng'
            : !open(i)
              ? 'Đã trao trả'
              : busy(board, id)
                ? 'Đang bàn giao'
                : i.lost
                  ? 'Đang tìm đồ'
                  : 'Đang tìm chủ'}{' '}
          · {i.category} {i.color}
        </T>
      </View>
      {!!error && <Notice error>{error}</Notice>}
      <View style={s.card}>
        <View style={s.row}>
          <MapPin color={c.indigo} size={20} />
          <T b style={s.fill}>
            {(i.locations || [i.building]).join(', ')} · {i.campus}
          </T>
        </View>
        {!!i.specificLocation && <T>{i.specificLocation}</T>}
        <T>{formatDateTime(i.foundAt)}</T>
        {!!i.description && <T>{i.description}</T>}
        {!!i.custody && (
          <T b color={c.success}>
            {i.custody}
          </T>
        )}
      </View>
      <T>Người đăng · {board.getUser(i.finderId)?.name || i.finderName || 'Sinh viên HCMUT'}</T>
      {!mine &&
        !i.lost &&
        remote?.id === i.id &&
        available &&
        !related.some((x) => x.status === 'pending') && (
          <>
            <Notice>Thông tin liên hệ được ẩn cho đến khi yêu cầu được duyệt.</Notice>
            <Button icon={ShieldCheck} label="Yêu cầu nhận đồ" onPress={() => set(true)} />
          </>
        )}
      {sheet && <RequestSheet item={i} reportId={reportId} close={() => set(false)} />}
      {i.localOnly && (
        <Notice warn>Bản lưu riêng trong phiên này. Bài chưa được đăng công khai.</Notice>
      )}
      {mine && !i.lost && (
        <Section icon={ClipboardList} title={'Yêu cầu nhận đồ (' + related.length + ')'} />
      )}
      {related.map((x) => (
        <ClaimPanel key={x.id + currentUser.id} claim={x} item={i} />
      ))}
      {requests.map((x) => (
        <Button
          kind="outline"
          key={x.id}
          label="Theo dõi yêu cầu nhận đồ"
          onPress={() => showItem(x.itemId)}
        />
      ))}
      {mine &&
        i.localOnly &&
        i.status === 'OPEN' &&
        !busy(board, id) &&
        (i.closed ? (
          <Button label="Mở lại bài" onPress={() => act({ type: 'reopen', id })} />
        ) : closing ? (
          <>
            <Notice warn>Đóng bài sẽ ẩn bài khỏi trang chủ và hủy yêu cầu đang chờ.</Notice>
            <Button
              label="Xác nhận đóng bài"
              kind="danger"
              onPress={() => {
                act({ type: 'close', id });
                ask(false);
              }}
            />
            <Button label="Quay lại" kind="outline" onPress={() => ask(false)} />
          </>
        ) : (
          <>
            <Button
              kind="outline"
              label="Sửa bài đăng"
              onPress={() => router.push({ pathname: '/report', params: { id } })}
            />
            <Button kind="link" label="Đóng bài" onPress={() => ask(true)} />
          </>
        ))}
      {i.lost && mine && available && (
        <>
          <Section title="Gợi ý đồ nhặt được" icon={ClipboardList} />
          {!matches.length && <Notice>Chưa có vật phẩm phù hợp.</Notice>}
          {matches.map((m) => (
            <View key={m.item.id} style={s.group}>
              <T size={12} color={c.indigo}>
                {m.score}/10 · {m.reasons.join(' · ')}
              </T>
              <ItemCard item={m.item} reportId={i.id} />
            </View>
          ))}
        </>
      )}
      <Button
        label="Hoạt động của tôi"
        kind="outline"
        onPress={() => router.navigate('/activity')}
      />
    </Screen>
  );
}
