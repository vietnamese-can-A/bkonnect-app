import type { Item } from '@/features/app-state/workflow';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  View,
  Pressable,
  ScrollView,
  Image,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Linking,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  Send,
  CalendarCheck,
  MapPin,
  Mail,
  Clock3,
  CheckCircle2,
  ShieldCheck,
  MessageCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react-native';
import { conversation, type Conversation, type Update } from '@/api/handover';
import { Button, Chip, Field, goBack, Header, Notice, Screen, s, T } from '@/components/ui';
import { useAppState } from '@/features/app-state/app-state-context';
import { getFoundPostImageSource } from '@/features/posts/found-post-images';
import { formatDateTime } from '@/utils/date';
import { colors as c } from '@/constants/theme';

const styles = StyleSheet.create({
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: c.blueSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: { borderRadius: 16, paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1 },
  footer: {
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 8,
    borderTopWidth: 1,
    borderColor: c.border,
  },
  send: {
    backgroundColor: c.indigo,
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
const digits = (n: number) => String(n).padStart(2, '0');
function when(d: Date) {
  return (
    digits(d.getDate()) +
    '/' +
    digits(d.getMonth() + 1) +
    '/' +
    d.getFullYear() +
    ' ' +
    digits(d.getHours()) +
    ':' +
    digits(d.getMinutes())
  );
}
function appointment(value: string) {
  const parts = /^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)$/.exec(value.trim());
  if (!parts) return;
  const [, day, month, year, h, m] = parts.map(Number);
  const d = new Date(year, month - 1, day, h, m);
  if (d.getTime() > Date.now() && when(d) === value.trim()) return d.toISOString();
}
export default function Handover() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { claims, items, currentUser } = useAppState();
  const claim = claims.find((x) => x.id === id),
    item = items.find((i) => i.id === claim?.itemId);
  if (
    !claim ||
    !item ||
    ![claim.by, item.finderId].includes(currentUser.id) ||
    claim.status !== 'accepted'
  ) {
    return (
      <Screen title="Kết nối & Bàn giao đồ" back={goBack}>
        <Notice>
          {claim?.status === 'done'
            ? 'Hai bên đã xác nhận trao trả đồ.'
            : claim?.status === 'cancelled'
              ? 'Đã hủy bàn giao. Bài đăng đã được mở lại.'
              : 'Chỉ hai bên có yêu cầu đã được duyệt mới có thể trao đổi.'}
        </Notice>
        <Button label="Quay lại" onPress={goBack} />
      </Screen>
    );
  }
  return <Chat key={id} id={id} item={item} claimant={claim.by} reportId={claim.reportId} />;
}

function Chat({
  id,
  item,
  claimant,
  reportId,
}: {
  id: string;
  item: Item;
  claimant: string;
  reportId?: string;
}) {
  const { currentUser, syncClaim, items } = useAppState();
  const [data, setData] = useState<Conversation>(),
    [draft, write] = useState(''),
    [error, fail] = useState(''),
    [offline, disconnect] = useState(false),
    [sending, send] = useState(false);
  const [panel, show] = useState<'meeting' | 'confirm' | 'cancel' | null>(null);
  const [place, choose] = useState(''),
    [time, schedule] = useState(() => when(new Date(Date.now() + 3600000)));
  const [expanded, expand] = useState(true);
  const lastStatus = useRef(''),
    generation = useRef(0),
    posting = useRef(false),
    reading = useRef(false),
    scroll = useRef<ScrollView>(null),
    nearEnd = useRef(true);
  const bottom = useSafeAreaInsets().bottom;
  const finder = currentUser.id === item.finderId,
    otherId = finder ? claimant : item.finderId;
  const report = items.find((r) => r.id === reportId);
  const photo = getFoundPostImageSource(item);
  const load = useCallback(
    async (update?: Update) => {
      if (posting.current || (!update && reading.current)) return;
      const token = ++generation.current;
      if (update) {
        posting.current = true;
        send(true);
        fail('');
      } else reading.current = true;
      try {
        const next = await conversation(id, update);
        if (token !== generation.current) return;
        if (next.claim.itemId !== item.id || next.claim.by !== claimant || next.peer.id !== otherId)
          throw Error('Không đúng phiên bàn giao.');
        setData(next);
        disconnect(false);
        const status = JSON.stringify([next.claim.status, next.claim.given, next.claim.received]);
        if (status !== lastStatus.current) {
          lastStatus.current = status;
          syncClaim(next.claim);
        }
        if (update) {
          if (update.type === 'message') write('');
          show(null);
          nearEnd.current = true;
        }
      } catch (e) {
        if (token !== generation.current) return;
        if (update) fail((e as Error).message);
        else disconnect(true);
      } finally {
        if (update) {
          posting.current = false;
          send(false);
        } else reading.current = false;
      }
    },
    [claimant, id, item.id, otherId, syncClaim],
  );
  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') void load();
      }, 5000);
      return () => {
        clearInterval(timer);
        generation.current++;
        reading.current = false;
      };
    }, [load]),
  );
  const meeting = data?.meeting,
    confirmed = finder ? data?.claim.given : data?.claim.received;
  function end() {
    requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
  }
  useEffect(() => {
    if (panel || nearEnd.current) end();
  }, [panel, data?.messages.length, meeting?.id, meeting?.accepted]);
  function propose() {
    const at = appointment(time);
    if (!place.trim()) return fail('Hãy chọn hoặc nhập điểm hẹn.');
    if (!at) return fail('Nhập thời gian sắp tới theo mẫu DD/MM/YYYY HH:mm.');
    void load({ type: 'propose', place: place.trim(), at });
  }
  function message() {
    if (draft.trim()) void load({ type: 'message', text: draft.trim() });
  }
  const locations = ['Bàn bảo vệ ' + item.building, 'Sảnh thư viện', 'Văn phòng Đoàn – Hội'];
  const peer = data?.peer;
  return (
    <View style={{ flex: 1, backgroundColor: 'white' }}>
      <Header title="Kết nối & Bàn giao đồ" back={goBack} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.fill}>
        {offline && (
          <View style={s.row}>
            <View style={s.fill}>
              <Notice error>Chưa thể đồng bộ tin nhắn.</Notice>
            </View>
            <Button label="Thử lại" kind="link" onPress={() => load()} />
          </View>
        )}
        {!data && !offline && (
          <View style={{ padding: 16 }}>
            <T>Đang tải cuộc trò chuyện…</T>
          </View>
        )}
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 10 }}
          onScroll={(e) => {
            const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
            nearEnd.current = contentSize.height - layoutMeasurement.height - contentOffset.y < 100;
          }}
          scrollEventThrottle={100}
          onContentSizeChange={() => {
            if (nearEnd.current) end();
          }}
        >
          <View style={s.card}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => {
                nearEnd.current = false;
                expand(!expanded);
              }}
              style={s.row}
            >
              {photo && <Image source={photo} style={{ width: 52, height: 52, borderRadius: 7 }} />}
              <View style={s.fill}>
                <T color={c.indigo} b size={12}>
                  YÊU CẦU ĐÃ DUYỆT
                </T>
                <T b>{item.title}</T>
              </View>
              {expanded ? (
                <ChevronUp size={18} color={c.indigo} />
              ) : (
                <ChevronDown size={18} color={c.indigo} />
              )}
            </Pressable>
            {expanded && (
              <>
                <T size={13}>
                  {item.building} · {item.campus}
                </T>
                {report && (
                  <View style={s.blue}>
                    <T size={12} color={c.indigo}>
                      Bài báo mất liên kết
                    </T>
                    <T b>{report.title}</T>
                  </View>
                )}
                <Notice>
                  Ưu tiên gặp tại bàn bảo vệ hoặc sảnh thư viện. Đối chiếu vật phẩm trước khi xác
                  nhận.
                </Notice>
              </>
            )}
          </View>
          {peer && (
            <>
              <View style={s.row}>
                <View style={styles.avatar}>
                  <T b color={c.indigo}>
                    {peer.name
                      .split(' ')
                      .slice(-2)
                      .map((v) => v[0])
                      .join('')}
                  </T>
                </View>
                <View style={s.fill}>
                  <T b size={16}>
                    {peer.name}
                  </T>
                  <T size={12} color={c.textMuted}>
                    {finder ? 'Người nhận' : 'Người nhặt'}
                    {peer.faculty ? ' · ' + peer.faculty : ''}
                  </T>
                </View>
                {peer.email && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Liên hệ qua email"
                    style={{ padding: 11 }}
                    onPress={() =>
                      Linking.openURL('mailto:' + encodeURIComponent(peer.email ?? '')).catch(() =>
                        fail('Không mở được ứng dụng email.'),
                      )
                    }
                  >
                    <Mail color={c.indigo} size={21} />
                  </Pressable>
                )}
              </View>
              <View style={[s.row, { justifyContent: 'center' }]}>
                <ShieldCheck color={c.success} size={16} />
                <T size={12} color={c.textMuted}>
                  Đã kết nối hai bên
                </T>
              </View>
              {!data.messages.length && (
                <View style={s.center}>
                  <MessageCircle color={c.indigo} />
                  <T size={13}>Gửi lời chào để bắt đầu trao đổi.</T>
                </View>
              )}
              {data.messages.map((m) => {
                const mine = m.senderId === currentUser.id;
                return (
                  <View
                    key={m.id}
                    style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '84%', gap: 3 }}
                  >
                    <View
                      style={[
                        styles.bubble,
                        {
                          backgroundColor: mine ? c.indigo : 'white',
                          borderColor: mine ? c.indigo : c.border,
                          borderBottomLeftRadius: mine ? 16 : 3,
                          borderBottomRightRadius: mine ? 3 : 16,
                        },
                      ]}
                    >
                      <T color={mine ? 'white' : c.text}>{m.text}</T>
                    </View>
                    <T
                      size={11}
                      color={c.textMuted}
                      style={{ alignSelf: mine ? 'flex-end' : 'flex-start' }}
                    >
                      {formatDateTime(m.createdAt)}
                    </T>
                  </View>
                );
              })}
              {meeting && (
                <View style={s.card}>
                  <View style={s.row}>
                    <CalendarCheck size={19} color={c.indigo} />
                    <T b color={c.indigo} style={s.fill}>
                      Điểm hẹn bàn giao
                    </T>
                    <T size={12} b color={meeting.accepted ? c.success : c.warning}>
                      {meeting.accepted ? 'Đã thống nhất' : 'Chờ xác nhận'}
                    </T>
                  </View>
                  <View style={s.row}>
                    <MapPin size={18} color={c.indigo} />
                    <T style={s.fill} b>
                      {meeting.place}
                    </T>
                  </View>
                  <View style={s.row}>
                    <Clock3 size={18} color={c.indigo} />
                    <T>{formatDateTime(meeting.at)}</T>
                  </View>
                  <Button
                    kind="outline"
                    label="Xem bản đồ vị trí"
                    onPress={() =>
                      Linking.openURL(
                        'https://www.google.com/maps/search/?api=1&query=' +
                          encodeURIComponent(meeting.place + ' Đại học Bách Khoa ' + item.campus),
                      ).catch(() => fail('Không mở được bản đồ.'))
                    }
                  />
                  {!meeting.accepted &&
                    (meeting.by === currentUser.id ? (
                      <T size={12} color={c.textMuted}>
                        Đã gửi đề xuất cho {peer.name}.
                      </T>
                    ) : (
                      <Button
                        label="Đồng ý điểm hẹn"
                        disabled={sending}
                        onPress={() => load({ type: 'agree', meetingId: meeting.id })}
                      />
                    ))}
                </View>
              )}
              {(data.claim.given || data.claim.received) && (
                <Notice>
                  {confirmed
                    ? 'Bạn đã xác nhận. Đang chờ bên còn lại.'
                    : finder
                      ? 'Người mất đã xác nhận nhận đồ.'
                      : 'Người nhặt đã xác nhận giao đồ.'}
                </Notice>
              )}
              {panel === 'meeting' && (
                <View style={s.card}>
                  <T b size={16}>
                    Đề xuất điểm hẹn an toàn
                  </T>
                  <View style={s.wrap}>
                    {locations.map((v) => (
                      <Chip key={v} label={v} active={place === v} onPress={() => choose(v)} />
                    ))}
                  </View>
                  <Field label="Điểm hẹn" value={place} onChangeText={choose} maxLength={120} />
                  <Field
                    label="Ngày và giờ"
                    value={time}
                    onChangeText={schedule}
                    placeholder="DD/MM/YYYY HH:mm"
                  />
                  <Button label="Gửi đề xuất" disabled={sending} onPress={propose} />
                </View>
              )}
              {panel === 'confirm' && (
                <View style={s.card}>
                  <Notice warn>
                    Chỉ xác nhận sau khi đã giao nhận đúng món đồ. Bài sẽ hoàn tất khi cả hai bên
                    xác nhận.
                  </Notice>
                  <Button
                    disabled={sending}
                    label={finder ? 'Xác nhận đã giao' : 'Xác nhận đã nhận'}
                    onPress={() => load({ type: 'confirm' })}
                  />
                </View>
              )}
              {panel === 'cancel' && (
                <View style={s.card}>
                  <Notice warn>Hủy bàn giao sẽ kết thúc cuộc trò chuyện và mở lại bài đăng.</Notice>
                  <Button
                    disabled={sending}
                    kind="danger"
                    label="Hủy bàn giao và mở lại bài"
                    onPress={() => load({ type: 'cancel' })}
                  />
                </View>
              )}
              {!panel && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => show('cancel')}
                  style={{ alignSelf: 'center', padding: 8 }}
                >
                  <T size={12} color={c.textMuted}>
                    Bàn giao không thành công
                  </T>
                </Pressable>
              )}
            </>
          )}
        </ScrollView>
        {data && (
          <View style={[styles.footer, { paddingBottom: Math.max(bottom, 10) }]}>
            {!!error && <Notice error>{error}</Notice>}
            {panel ? (
              <Button
                label="Quay lại trò chuyện"
                kind="outline"
                disabled={sending}
                onPress={() => {
                  show(null);
                  fail('');
                }}
              />
            ) : (
              <>
                <View style={s.row}>
                  {!confirmed && (
                    <>
                      <View style={s.fill}>
                        <Button
                          small
                          kind="outline"
                          icon={MapPin}
                          label={meeting ? 'Đổi điểm hẹn' : 'Gợi ý điểm hẹn'}
                          onPress={() => show('meeting')}
                        />
                      </View>
                      <View style={s.fill}>
                        <Button
                          small
                          icon={CheckCircle2}
                          label={finder ? 'Đã giao đồ' : 'Đã nhận lại đồ'}
                          onPress={() => show('confirm')}
                        />
                      </View>
                    </>
                  )}
                </View>
                <View style={s.row}>
                  <TextInput
                    style={[s.field, s.fill]}
                    value={draft}
                    editable={!sending}
                    placeholder="Nhập tin nhắn…"
                    placeholderTextColor={c.textMuted}
                    accessibilityLabel="Tin nhắn"
                    maxLength={2000}
                    onChangeText={write}
                    onSubmitEditing={message}
                    onFocus={end}
                    returnKeyType="send"
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Gửi tin nhắn"
                    disabled={sending || !draft.trim()}
                    onPress={message}
                    style={[styles.send, { opacity: draft.trim() ? 1 : 0.55 }]}
                  >
                    <Send size={21} color="white" />
                  </Pressable>
                </View>
              </>
            )}
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}
