import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { colors, radii } from '@/constants/theme';
import { useAppState } from '@/features/app-state/app-state-context';
import { ProofPhoto } from '@/features/claims/proof-photo';
import { secretLabels, secretValue } from '@/features/posts/secret-fields';
import { apiFetch } from '@/services/apiService';
import type { Claim, FoundPost, SecretField } from '@/types/domain';
import { formatDateTime } from '@/utils/date';

type Action = 'accept' | 'reject' | 'confirm' | 'reopen';
const states = {
  ACCEPTED: { label: 'Đang bàn giao', color: colors.blueDark, priority: 0 },
  PENDING: { label: 'Chờ duyệt', color: colors.warning, priority: 1 },
  COMPLETED: { label: 'Đã trao trả', color: colors.success, priority: 2 },
  FAILED: { label: 'Đã mở lại', color: colors.textMuted, priority: 2 },
  REJECTED: { label: 'Đã từ chối', color: colors.textMuted, priority: 2 },
};

const shortId = (claim: Claim) => '#' + claim.id.slice(-6).toUpperCase();

// Every pending answer next to the finder's own value, one secret detail at a time.
function CompareClaims({ post, claims }: { post: FoundPost; claims: Claim[] }) {
  const rows = (post.questions ?? []).map(field => ({
    label: secretLabels[field], mine: secretValue(post, field), read: (claim: Claim) => claim.answers?.[field],
  }));
  rows.push({ label: 'Mô tả', mine: post.secretDescription || '', read: claim => claim.note });
  rows.push({ label: 'Ảnh minh chứng', mine: '', read: claim => claim.hasPhoto ? 'Có, xem trong yêu cầu bên dưới' : 'Không có' });
  return (
    <View style={styles.card}>
      <Text style={styles.title}>So sánh {claims.length} yêu cầu</Text>
      <Text style={styles.caption}>Bạn là người quyết định ai mô tả đúng hơn. App không tự chấm điểm.</Text>
      {rows.map(row => (
        <View key={row.label} style={styles.proof}>
          <Text style={styles.eyebrow}>{row.label.toUpperCase()}</Text>
          {!!row.mine && <Text style={styles.mine}>Bạn ghi: {row.mine}</Text>}
          {claims.map(claim => (
            <Text key={claim.id} style={styles.note}>
              <Text style={styles.code}>{shortId(claim)}</Text>  {row.read(claim) || 'Chưa trả lời'}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

function ClaimCard({ claim, post, reserved, showItem, onChanged }: {
  claim: Claim;
  post?: FoundPost;
  reserved: boolean;
  showItem: boolean;
  onChanged: () => Promise<void>;
}) {
  const { currentUser } = useAppState();
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const finder = currentUser.id === claim.finderId;
  const accepted = claim.status === 'ACCEPTED';
  const confirmed = finder ? claim.handedOver : claim.received;
  const peerConfirmed = finder ? claim.received : claim.handedOver;
  const contact = finder ? claim.contacts?.claimant : claim.contacts?.finder;
  const status = states[claim.status];
  const confirmLabel = finder ? 'Tôi đã giao đồ' : 'Tôi đã nhận đồ';
  const prompts = {
    accept: 'Bạn đã kiểm tra bằng chứng? Khi chấp nhận, hai bên sẽ thấy liên hệ của nhau và món đồ được giữ cho yêu cầu này.',
    reject: 'Từ chối yêu cầu này? Người gửi sẽ thấy quyết định của bạn.',
    confirm: finder
      ? 'Bạn đã giao món đồ tận tay người nhận? Chỉ xác nhận sau khi bàn giao.'
      : 'Bạn đã nhận đúng món đồ? Chỉ xác nhận khi đã cầm đồ trên tay.',
    reopen: 'Việc bàn giao không thành công? Hai bên sẽ ngừng chia sẻ liên hệ và bài nhặt sẽ xuất hiện lại.',
  };

  async function submit(decision: Action) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await apiFetch<Claim>('/claims/' + claim.id + '/' + decision, { method: 'POST' });
      if (!result.success) {
        setError(result.message || 'Chưa cập nhật được yêu cầu. Vui lòng thử lại.');
      }
      setAction(null);
      if (result.success || result.statusCode === 409 || result.statusCode === 404) {
        await onChanged();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Text style={styles.eyebrow}>{finder ? 'YÊU CẦU ĐẾN' : 'YÊU CẦU ĐÃ GỬI'}</Text>
        <Text style={[styles.status, { color: status.color }]}>
          {claim.status === 'PENDING' && !finder ? 'Đã gửi · ' : ''}{status.label}
        </Text>
      </View>
      {showItem && (
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/found/[id]', params: { id: claim.foundPostId } })}
          style={({ pressed }) => [styles.titleRow, pressed && styles.pressed]}>
          <Text style={styles.title}>{claim.itemTitle || 'Vật phẩm #' + claim.foundPostId.slice(-6)}</Text>
          <Text style={styles.arrow}>›</Text>
        </Pressable>
      )}
      <Text style={styles.caption}>{formatDateTime(claim.createdAt)} · {shortId(claim)}</Text>
      <View style={styles.proof}>
        <Text style={styles.eyebrow}>BẰNG CHỨNG RIÊNG</Text>
        {(Object.entries(claim.answers ?? {}) as [SecretField, string][]).map(([field, answer]) => (
          <View key={field}>
            <Text selectable style={styles.note}>
              <Text style={styles.code}>{secretLabels[field]}:</Text> {answer}
            </Text>
            {finder && post && <Text style={styles.mine}>Bạn ghi: {secretValue(post, field)}</Text>}
          </View>
        ))}
        <Text selectable style={styles.note}>{claim.note}</Text>
        {finder && !!post?.secretDescription && (
          <Text style={styles.mine}>Mô tả bí mật của bạn: {post.secretDescription}</Text>
        )}
        {claim.hasPhoto && <ProofPhoto claimId={claim.id} />}
      </View>
      {accepted && !finder && !!claim.custody && (
        <View style={styles.contact}>
          <Text style={styles.eyebrow}>NƠI GIỮ ĐỒ</Text>
          {/* The label is written from the finder's side: "Tôi đang tự giữ". */}
          <Text style={styles.contactValue}>{claim.custody.replace('Tôi đang', 'Người nhặt đang')}</Text>
          <Text style={styles.caption}>Mở trang vật phẩm để xem các thông tin người nhặt đã giữ kín.</Text>
        </View>
      )}
      {accepted && contact && (
        <View style={styles.contact}>
          <Text style={styles.eyebrow}>{finder ? 'LIÊN HỆ NGƯỜI NHẬN' : 'LIÊN HỆ NGƯỜI NHẶT'}</Text>
          <Text selectable style={styles.contactValue}>{contact}</Text>
          <Text style={styles.caption}>Hẹn gặp tại nơi công cộng. Kiểm tra đặc điểm riêng trước khi giao nhận.</Text>
        </View>
      )}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {busy ? (
        <ActivityIndicator color={colors.indigo} accessibilityLabel="Đang cập nhật yêu cầu" />
      ) : action ? (
        <View style={styles.actions}>
          <Text style={styles.note}>{prompts[action]}</Text>
          <PrimaryButton
            label={action === 'confirm' ? (finder ? 'Xác nhận đã giao' : 'Xác nhận đã nhận') : 'Xác nhận'}
            tone={action === 'reject' || action === 'reopen' ? 'danger' : 'success'}
            onPress={() => void submit(action)}
          />
          <PrimaryButton label="Quay lại" tone="secondary" onPress={() => setAction(null)} />
        </View>
      ) : accepted ? (
        <View style={styles.actions}>
          <Text style={styles.note}>
            {confirmed
              ? (finder ? 'Bạn đã giao đồ. Đang chờ người nhận xác nhận.' : 'Bạn đã nhận đồ. Đang chờ người nhặt xác nhận.')
              : peerConfirmed
                ? (finder ? 'Người nhận đã xác nhận nhận đồ.' : 'Người nhặt đã xác nhận giao đồ.')
                : 'Cả hai bên cần xác nhận sau khi giao nhận.'}
          </Text>
          {!confirmed && <PrimaryButton label={confirmLabel} tone="success" onPress={() => setAction('confirm')} />}
          <PrimaryButton label="Giao không thành công" tone="secondary" onPress={() => setAction('reopen')} />
        </View>
      ) : claim.status === 'PENDING' && finder ? (
        <View style={styles.actions}>
          {reserved ? (
            <Text style={styles.caption}>Món đồ đang được bàn giao cho một yêu cầu khác.</Text>
          ) : (
            <PrimaryButton label="Chấp nhận" onPress={() => setAction('accept')} />
          )}
          <PrimaryButton label="Từ chối" tone="secondary" onPress={() => setAction('reject')} />
        </View>
      ) : claim.status === 'PENDING' ? (
        <Text style={styles.caption}>Người nhặt sẽ kiểm tra bằng chứng. Liên hệ sẽ hiện khi họ chấp nhận.</Text>
      ) : null}
    </View>
  );
}

// The same controls handle both the activity inbox and an individual item.
export function ClaimsList({ itemId, onChanged }: {
  itemId?: string;
  onChanged?: () => Promise<void>;
} = {}) {
  const { claims, currentUser, foundPosts, refreshActivities } = useAppState();
  const visible = claims.filter(claim =>
    (!itemId || claim.foundPostId === itemId) &&
    (claim.claimantId === currentUser.id || claim.finderId === currentUser.id)
  );
  const reserved = new Set(visible.filter(c => c.status === 'ACCEPTED').map(c => c.foundPostId));
  // Only the finder's own posts are in foundPosts, so nobody else gets the comparison.
  const post = itemId ? foundPosts.find(item => item.id === itemId) : undefined;
  const pending = visible.filter(claim => claim.status === 'PENDING');
  if (!visible.length) {
    return itemId ? null : (
      <View style={styles.card}>
        <Text style={styles.title}>Chưa có yêu cầu</Text>
        <Text style={styles.note}>Yêu cầu nhận đồ bạn gửi hoặc nhận được sẽ xuất hiện ở đây.</Text>
      </View>
    );
  }
  return (
    <View style={styles.stack}>
      {post && pending.length > 1 && <CompareClaims post={post} claims={pending} />}
      {visible.sort((a, b) => states[a.status].priority - states[b.status].priority).map(claim => (
        <ClaimCard
          key={claim.id + claim.status + Number(claim.handedOver) + Number(claim.received)}
          claim={claim}
          post={foundPosts.find(item => item.id === claim.foundPostId)}
          reserved={reserved.has(claim.foundPostId)}
          showItem={!itemId}
          onChanged={onChanged ?? refreshActivities}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radii.large, gap: 10, padding: 15 },
  row: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' },
  eyebrow: { color: colors.textMuted, fontSize: 11, letterSpacing: 0.4, fontWeight: '700' },
  status: { fontSize: 13, fontWeight: '800' },
  titleRow: { flexDirection: 'row', alignItems: 'center', minHeight: 42, gap: 10 },
  title: { flex: 1, color: colors.indigoDark, fontSize: 17, fontWeight: '800' },
  arrow: { color: colors.blueDark, fontSize: 24 },
  pressed: { opacity: 0.65 },
  caption: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  proof: { backgroundColor: colors.backgroundCool, padding: 12, gap: 6, borderRadius: radii.medium },
  note: { color: colors.text, fontSize: 14, lineHeight: 21 },
  mine: { color: colors.success, fontSize: 13, lineHeight: 19, fontWeight: '700' },
  code: { color: colors.indigoDark, fontWeight: '800' },
  contact: { backgroundColor: colors.blueSoft, gap: 6, padding: 12, borderRadius: radii.medium },
  contactValue: { color: colors.blueDark, fontSize: 16, fontWeight: '800' },
  actions: { gap: 8 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
});
