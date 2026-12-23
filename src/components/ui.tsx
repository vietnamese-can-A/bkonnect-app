import { useEffect, useState, type ReactNode } from 'react';
import {
  Text,
  Modal,
  TextInput,
  View,
  ScrollView,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Image,
  type TextInputProps,
  type TextStyle,
  type StyleProp,
  type ScrollViewProps,
} from 'react-native';
import { ArrowLeft, Bell, X, UserRound, Check, Info, type LucideIcon } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { colors as c } from '@/constants/theme';
import { useAppState } from '@/features/app-state/app-state-context';
import { statusLabel } from '@/features/app-state/workflow';
import type { Match } from '@/types/domain';

export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  card: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    padding: 14,
    gap: 10,
    backgroundColor: 'white',
  },
  field: {
    color: c.text,
    fontSize: 14,
    fontFamily: 'BK',
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: c.borderStrong,
    borderRadius: 10,
    backgroundColor: 'white',
  },
  hero: { height: 206, width: '100%', borderRadius: 10, backgroundColor: c.indigoSoft },
  fill: { flex: 1 },
  group: { gap: 8 },
  center: { alignItems: 'center', gap: 10 },
  blue: { backgroundColor: c.blueSoft, padding: 14, borderRadius: 10, gap: 8 },
});
export function T({
  children,
  b,
  size = 14,
  color = c.text,
  style,
}: {
  children: ReactNode;
  b?: boolean;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text
      style={[
        { fontFamily: b ? 'BKBold' : 'BK', fontSize: size, lineHeight: size + 7, color },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Button({
  label,
  onPress,
  kind = 'primary',
  icon: Icon,
  small,
  disabled,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'outline' | 'danger' | 'link';
  icon?: LucideIcon;
  small?: boolean;
  disabled?: boolean;
}) {
  const color = kind === 'outline' || kind === 'link' ? c.indigo : 'white';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.row,
        {
          gap: 6,
          justifyContent: 'center',
          paddingHorizontal: small ? 12 : 15,
          paddingVertical: 9,
          minHeight: small ? 44 : 48,
          borderRadius: 10,
          borderWidth: kind === 'outline' ? 1 : 0,
          borderColor: c.borderStrong,
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
          backgroundColor:
            kind === 'primary'
              ? c.indigo
              : kind === 'danger'
                ? c.danger
                : kind === 'outline'
                  ? 'white'
                  : 'transparent',
        },
      ]}
    >
      {Icon && <Icon color={color} size={18} />}
      <T b size={small ? 13 : 14} color={color} style={{ flexShrink: 1, textAlign: 'center' }}>
        {label}
      </T>
    </Pressable>
  );
}
export function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[
        s.row,
        {
          gap: 4,
          paddingHorizontal: 11,
          minHeight: 44,
          backgroundColor: active ? c.indigo : c.blueSoft,
          borderRadius: 10,
        },
      ]}
    >
      {active && <Check size={14} color="white" />}
      <T b={active} size={12} color={active ? 'white' : c.text}>
        {label}
      </T>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <T b>{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.textMuted}
        {...props}
        style={[
          s.field,
          props.multiline && { minHeight: 98, textAlignVertical: 'top' },
          props.style,
        ]}
      />
    </View>
  );
}
export function Notice({
  children,
  error,
  warn,
}: {
  children: ReactNode;
  error?: boolean;
  warn?: boolean;
}) {
  const color = error ? c.danger : warn ? c.warning : c.indigo;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        s.row,
        {
          backgroundColor: error ? c.dangerSoft : warn ? c.warningSoft : c.blueSoft,
          padding: 13,
          borderRadius: 10,
          alignItems: 'flex-start',
        },
      ]}
    >
      <Info size={17} color={color} />
      <T style={s.fill} size={13} color={error ? color : c.text}>
        {children}
      </T>
    </View>
  );
}
export function Section({ title, icon: Icon }: { title: string; icon: LucideIcon }) {
  return (
    <View style={[s.row, { marginTop: 6 }]}>
      <View style={{ backgroundColor: c.indigo, padding: 6, borderRadius: 7 }}>
        <Icon color="white" size={17} />
      </View>
      <T size={16} b>
        {title}
      </T>
    </View>
  );
}
function NotificationBell() {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Thông báo"
        accessibilityState={{ expanded: visible }}
        style={{ padding: 12 }}
        onPress={() => setVisible(true)}
      >
        <Bell size={21} color="white" />
      </Pressable>
      {visible && <NotificationPopup close={() => setVisible(false)} />}
    </>
  );
}

function NotificationPopup({ close }: { close: () => void }) {
  const { activity, items, currentUser, claims } = useAppState();
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    activity()
      .then((rows) => {
        if (active) setMatches(rows ?? []);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activity, attempt]);
  const byId = new Map(items.map((i) => [i.id, i]));
  const notifications = [
    ...claims
      .filter((x) => x.by === currentUser.id || byId.get(x.itemId)?.finderId === currentUser.id)
      .map((x) => ({
        key: 'claim-' + x.id,
        id: x.itemId,
        title: statusLabel(x),
        body: byId.get(x.itemId)?.title || 'Yêu cầu nhận đồ',
      })),
    ...matches
      .filter((m) => m.status === 'POSSIBLE')
      .map((m) => ({
        key: 'match-' + m.id,
        id: m.foundPostId,
        title: 'Có đồ vật có thể trùng khớp',
        body:
          byId.get(m.foundPostId)?.title ||
          byId.get(m.lostReportId)?.title ||
          'Xem chi tiết vật phẩm',
      })),
  ];
  return (
    <Modal transparent visible animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: '#09203966' }}>
        <Pressable
          accessibilityLabel="Đóng nền thông báo"
          onPress={close}
          style={StyleSheet.absoluteFill}
        />
        <SafeAreaView
          edges={['top']}
          pointerEvents="box-none"
          style={{ width: '100%', maxWidth: 560, alignSelf: 'center', maxHeight: '85%' }}
        >
          <View
            accessibilityViewIsModal
            style={[s.card, { marginHorizontal: 12, marginTop: 56, paddingTop: 6, flexShrink: 1 }]}
          >
            <View style={s.row}>
              <Bell size={21} color={c.indigo} />
              <T b size={18} style={s.fill}>
                Thông báo
              </T>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng thông báo"
                onPress={close}
                style={{ padding: 12 }}
              >
                <X color={c.textMuted} size={20} />
              </Pressable>
            </View>
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 10 }}>
              {loading && <T color={c.textMuted}>Đang tải thông báo…</T>}
              {error && (
                <>
                  <Notice error>Không tải được cập nhật từ máy chủ.</Notice>
                  <Button
                    kind="outline"
                    label="Thử lại"
                    onPress={() => {
                      setLoading(true);
                      setError(false);
                      retry((n) => n + 1);
                    }}
                  />
                </>
              )}
              {!loading && !error && !notifications.length && (
                <View style={[s.center, { paddingVertical: 20 }]}>
                  <T b>Chưa có thông báo</T>
                  <T size={13} color={c.textMuted} style={{ textAlign: 'center' }}>
                    Gợi ý đồ vật và cập nhật yêu cầu nhận đồ sẽ xuất hiện ở đây.
                  </T>
                </View>
              )}
              {notifications.map((n) => (
                <Pressable
                  key={n.key}
                  accessibilityRole="button"
                  style={s.blue}
                  onPress={() => {
                    close();
                    router.push({ pathname: '/found/[id]', params: { id: n.id } });
                  }}
                >
                  <T b color={c.indigo}>
                    {n.title}
                  </T>
                  <T size={13}>{n.body}</T>
                </Pressable>
              ))}
            </ScrollView>
            <Button
              label="Xem tất cả hoạt động"
              onPress={() => {
                close();
                router.navigate('/activity');
              }}
            />
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export function Header({
  title,
  back,
  guest,
}: {
  title?: string;
  back?: () => void;
  guest?: boolean;
}) {
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: c.indigo }}>
      <View style={[s.row, { minHeight: 56, paddingHorizontal: back ? 6 : 16, gap: 6 }]}>
        {back && (
          <Pressable
            accessibilityLabel="Quay lại"
            accessibilityRole="button"
            onPress={back}
            style={{ padding: 11 }}
          >
            <ArrowLeft size={22} color="white" />
          </Pressable>
        )}
        <Image
          resizeMode="contain"
          style={{ height: 32, width: 40, backgroundColor: 'white', borderRadius: 4 }}
          source={require('@/assets/images/demo/hcmut-logo-home.png')}
        />
        <View style={s.fill}>
          <T b size={title ? 16 : 21} color="white">
            {title || 'BKonnect'}
          </T>
          {title && (
            <T color="white" size={10}>
              BKonnect HCMUT
            </T>
          )}
        </View>
        {!guest && (
          <>
            {!back && <NotificationBell />}
            <Pressable
              hitSlop={6}
              accessibilityLabel="Tài khoản"
              style={{
                padding: 7,
                borderWidth: 1,
                borderColor: 'white',
                borderRadius: 10,
                marginRight: back ? 8 : 0,
              }}
              onPress={() => router.navigate('/profile')}
            >
              <UserRound size={18} color="white" />
            </Pressable>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
export function Screen({
  children,
  title,
  back,
  guest,
  scrollKey,
  ...props
}: ScrollViewProps & { title?: string; back?: () => void; guest?: boolean; scrollKey?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: 'white' }}>
      <Header title={title} back={back} guest={guest} />
      <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          key={scrollKey}
          automaticallyAdjustKeyboardInsets={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingTop: 22, paddingBottom: 48, gap: 16 }}
          {...props}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
