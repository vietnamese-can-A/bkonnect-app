import type { ImagePickerAsset } from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppHeader } from '@/components/app-header';
import { FormField, FormTextInput } from '@/components/form-field';
import { ImagePickerField } from '@/components/image-picker-field';
import { PrimaryButton } from '@/components/primary-button';
import { SelectField } from '@/components/select-field';
import { FoundPostStatusBadge } from '@/components/status-badge';
import { colors, radii } from '@/constants/theme';
import { useAppState } from '@/features/app-state/app-state-context';
import { ClaimsList } from '@/features/claims/claims-list';
import { photoFile } from '@/features/posts/photo-file';
import { secretLabels, secretQuestions } from '@/features/posts/secret-fields';
import { useFieldScroll } from '@/hooks/use-field-scroll';
import { apiFetch, client } from '@/services/apiService';
import type { Claim, FoundPost, Match, SecretField } from '@/types/domain';
import { formatDateTime, formatRelativeTime } from '@/utils/date';

export default function FoundItemDetailScreen() {
  const { id, matchId } = useLocalSearchParams<{ id: string; matchId?: string }>();
  return <Detail key={id} id={id} matchId={matchId} />;
}

function Detail({ id, matchId }: { id: string; matchId?: string }) {
  const { currentUser, claims, matches, activityLoading, activityError, refreshActivities } = useAppState();
  const [post, setPost] = useState<FoundPost | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const { scroll, content, register, showField } = useFieldScroll();
  const reload = useCallback(async () => {
    const request = ++sequence.current;
    setRefreshing(true);
    const [result] = await Promise.all([
      apiFetch<FoundPost>('/items/' + encodeURIComponent(id)),
      refreshActivities(),
    ]);
    if (request !== sequence.current) return;
    if (result.data) {
      setPost(result.data);
      setError('');
    } else {
      if (result.statusCode === 404) setPost(null);
      setError(result.message || 'Chưa tải được vật phẩm.');
    }
    setRefreshing(false);
  }, [id, refreshActivities]);

  useFocusEffect(useCallback(() => {
    void reload();
    return () => { sequence.current++; };
  }, [reload]));

  const related = claims.filter(claim => claim.foundPostId === id);
  const active = related.some(c => c.status === 'PENDING' || c.status === 'ACCEPTED' || c.status === 'COMPLETED');
  const match = matches.find(m => m.foundPostId === id && (matchId ? m.id === matchId : m.status === 'POSSIBLE'));
  const issue = error || activityError;

  return (
    <SafeAreaView edges={['bottom']} style={styles.screen}>
      <AppHeader title="Chi tiết vật phẩm" showBack />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          ref={scroll}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={reload} />}
          contentContainerStyle={styles.outer}>
          <View ref={content} style={styles.content}>
          {post ? <ItemSummary post={post} mine={post.finderId === currentUser.id} /> : !issue && <ActivityIndicator color={colors.indigo} />}
          {!!issue && (
            <View style={styles.card}>
              <Text accessibilityRole="alert" style={styles.error}>{issue}</Text>
              <PrimaryButton label="Thử lại" tone="secondary" disabled={refreshing} onPress={reload} />
            </View>
          )}
          {post && !issue && (
            <>
              {match?.status === 'POSSIBLE' && <MatchHint match={match} />}
              <View style={styles.row}>
                <Text style={styles.heading}>Yêu cầu nhận đồ</Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={refreshing}
                  onPress={reload}
                  style={styles.refresh}>
                  <Text style={styles.link}>{refreshing ? 'Đang tải…' : 'Làm mới'}</Text>
                </Pressable>
              </View>
              {post.finderId !== currentUser.id && post.status === 'OPEN' && !active && (
                <ClaimForm
                  post={post}
                  suggestedId={match?.status === 'POSSIBLE' ? match.lostReportId : undefined}
                  onChanged={reload}
                  register={register}
                  showField={showField}
                />
              )}
              {post.finderId === currentUser.id && !related.length && !activityLoading && (
                <Text style={styles.caption}>Chưa có yêu cầu nào cho bài đăng của bạn.</Text>
              )}
              {post.status !== 'OPEN' && <Text style={styles.caption}>Bài đăng đã ngừng nhận yêu cầu.</Text>}
              <ClaimsList itemId={id} onChanged={reload} />
            </>
          )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ItemSummary({ post, mine }: { post: FoundPost; mine: boolean }) {
  const [badImage, setBadImage] = useState('');
  const image = post.imageUri || post.imageUrl;
  const secrets = post.secretFields ?? [];
  // The API leaves this out unless the viewer may see the secret details.
  const revealed = post.secretDescription !== undefined;
  const names = [...secrets.map(field => secretLabels[field].toLowerCase()),
    ...(post.hasSecretDescription ? ['mô tả bí mật'] : [])].join(', ');
  return (
    <View style={styles.card}>
      {!!image && image !== badImage && (
        <Image source={{ uri: image }} accessibilityLabel={post.title} resizeMode="contain"
          onError={() => setBadImage(image)} style={styles.image} />
      )}
      <View style={styles.row}>
        <FoundPostStatusBadge status={post.status} />
        <Text style={styles.caption}>Đăng {formatRelativeTime(post.createdAt).toLowerCase()}</Text>
      </View>
      <Text style={styles.title} accessibilityRole="header">{post.title}</Text>
      <Text style={styles.meta}>{[post.category, post.color].filter(Boolean).join(' · ')}</Text>
      {!!post.description && <Text style={styles.body}>{post.description}</Text>}
      <View style={styles.details}>
        <Text style={styles.label}>ĐỊA ĐIỂM VÀ THỜI GIAN NHẶT</Text>
        <Text style={styles.body}>
          {[post.campus, post.building, post.specificLocation].filter(Boolean).join(' · ') || 'Địa điểm được giữ kín'}
        </Text>
        <Text style={styles.body}>{post.foundAt ? formatDateTime(post.foundAt) : 'Thời gian được giữ kín'}</Text>
      </View>
      <Text style={styles.label}>NGƯỜI NHẶT</Text>
      <Text style={styles.body}>
        {post.finder ? post.finder.fullName + ' · ' + post.finder.maskedStudentId : 'Thành viên BKonnect'}
      </Text>
      {!!post.custody && <Text style={styles.caption}>{post.custody}</Text>}
      {!!post.secretDescription && (
        <>
          <Text style={styles.label}>MÔ TẢ BÍ MẬT</Text>
          <Text style={styles.body}>{post.secretDescription}</Text>
        </>
      )}
      {!!names && (
        <Text style={styles.secret}>
          {(mine ? '◆ Bạn đang giữ bí mật: ' : revealed
            ? '◆ Yêu cầu của bạn đã được chấp nhận nên bạn xem được: '
            : '◆ Người nhặt giữ bí mật: ') + names + '.'}
        </Text>
      )}
    </View>
  );
}

function MatchHint({ match }: { match: Match }) {
  const { dismissMatch, markMatchRead, lostReports } = useAppState();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const report = lostReports.find(item => item.id === match.lostReportId);
  useEffect(() => {
    if (!match.isRead) void markMatchRead(match.id);
  }, [markMatchRead, match.id, match.isRead]);
  async function dismiss() {
    setBusy(true);
    try {
      await dismissMatch(match.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa thể bỏ qua gợi ý.');
    } finally { setBusy(false); }
  }
  return (
    <View style={[styles.card, styles.suggestion]}>
      <View style={styles.row}>
        <Text style={styles.heading}>Có thể là {report?.itemName || 'đồ của bạn'}</Text>
        <Text style={styles.score}>{match.score}/10</Text>
      </View>
      <Text style={styles.body}>{match.reasons.join(' · ')}</Text>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <PrimaryButton label="Bỏ qua gợi ý" tone="secondary" disabled={busy} onPress={dismiss} />
    </View>
  );
}

type ClaimErrors = Partial<Record<SecretField | 'note' | 'phone', string>>;

function ClaimForm({ post, suggestedId, onChanged, register, showField }: {
  post: FoundPost;
  suggestedId?: string;
  onChanged: () => Promise<void>;
  register: ReturnType<typeof useFieldScroll>['register'];
  showField: (name: string) => void;
}) {
  const { claims, lostReports } = useAppState();
  const questions = post.questions ?? [];
  const [answers, setAnswers] = useState<Partial<Record<SecretField, string>>>({});
  const [note, setNote] = useState('');
  const [phone, setPhone] = useState('');
  const [selection, setSelection] = useState<string>();
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<ClaimErrors>({});
  const [photo, setPhoto] = useState<ImagePickerAsset>();
  // Kept when only the claim fails, so a retry does not upload the photo again.
  const [uploaded, setUploaded] = useState('');
  const [sending, setSending] = useState(false);
  const reserved = new Set(claims.filter(c => c.status === 'ACCEPTED').map(c => c.lostPostId));
  const available = lostReports.filter(l => l.status === 'SEARCHING' && !reserved.has(l.id));
  const options = [
    { id: '', label: 'Không liên kết bài báo mất' },
    ...available.map(l => ({ id: l.id, label: l.itemName + ' · ' + formatDateTime(l.lostAt) + ' · #' + l.id.slice(-6) })),
  ];
  const selected = options.find(option => option.id === (selection ?? suggestedId)) ?? options[0];

  async function send() {
    if (sending) return;
    const found: ClaimErrors = {};
    for (const field of questions) {
      if (!answers[field]?.trim()) found[field] = 'Hãy trả lời câu này. Nếu không nhớ, ghi “Không nhớ”.';
    }
    if (!note.trim()) found.note = 'Hãy mô tả một dấu hiệu riêng để người nhặt đối chiếu.';
    const contactPhone = phone.replace(/[\s()-]/g, '');
    if (contactPhone && !/^\+?\d{8,15}$/.test(contactPhone)) found.phone = 'Kiểm tra lại số điện thoại của bạn.';
    setErrors(found);
    // In screen order: questions, then note, then phone.
    const first = [...questions, 'note' as const, 'phone' as const].find(key => found[key]);
    if (first) return showField(first);
    setSending(true);
    setError('');
    try {
      const proofPhoto = photo ? uploaded || await client.uploadClaimPhoto(photoFile(photo)) : undefined;
      setUploaded(proofPhoto ?? '');
      const response = await apiFetch<Claim>('/items/' + encodeURIComponent(post.id) + '/claim', {
        method: 'POST',
        body: {
          note: note.trim(), lostPostId: selected.id || undefined, contactPhone: contactPhone || undefined, proofPhoto,
          // Only what is asked now: the finder may have changed the questions since the form opened.
          answers: Object.fromEntries(questions.map(field => [field, answers[field]?.trim()])),
        },
      });
      if (!response.success) setError(response.message || 'Chưa gửi được yêu cầu.');
      if (response.success || response.statusCode === 409 || response.statusCode === 400) await onChanged();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa gửi được yêu cầu.');
    } finally { setSending(false); }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.body}>Gửi bằng chứng riêng cho người nhặt. Đừng ghi số giấy tờ, mật khẩu hoặc mã xác thực.</Text>
      {available.length > 0 && (
        <FormField label="Bài báo mất của bạn" hint="Bài được liên kết sẽ tự đóng khi hai bên xác nhận đã giao nhận.">
          <SelectField title="Liên kết bài báo mất" value={selected.label}
            options={options.map(option => option.label)}
            onChange={label => setSelection(options.find(option => option.label === label)?.id)} />
        </FormField>
      )}
      {questions.length > 0 && (
        <Text style={styles.body}>
          Người nhặt giữ kín vài thông tin và cần bạn tự mô tả. Nếu không nhớ mục nào, ghi “Không nhớ”.
        </Text>
      )}
      {questions.map(field => (
        <FormField key={field} ref={register(field)} error={errors[field]} label={secretQuestions[field] ?? secretLabels[field]} required>
          <FormTextInput
            accessibilityLabel={secretQuestions[field] ?? secretLabels[field]}
            maxLength={300}
            editable={!sending}
            value={answers[field] ?? ''}
            onChangeText={value => {
              setAnswers(previous => ({ ...previous, [field]: value }));
              setErrors({});
            }}
          />
        </FormField>
      ))}
      <FormField ref={register('note')} error={errors.note} label="Đặc điểm riêng" required
        hint={(post.hasSecretDescription ? 'Người nhặt có một mô tả bí mật để đối chiếu. Hãy mô tả càng chính xác càng tốt. ' : '') +
          'Ghi điều chưa có trong bài đăng. Chỉ bạn và người nhặt xem được nội dung này.'}>
        <FormTextInput
          accessibilityLabel="Đặc điểm riêng"
          maxLength={1000}
          multiline
          editable={!sending}
          value={note}
          onChangeText={value => { setNote(value); setErrors({}); }}
          placeholder="Ví dụ, trong ngăn nhỏ có một vé xem phim…"
        />
      </FormField>
      <FormField label="Ảnh minh chứng (tùy chọn)"
        hint="Chỉ bạn và người nhặt mở được ảnh này. Hãy che số giấy tờ và thông tin cá nhân.">
        <ImagePickerField
          imageUri={photo?.uri}
          title="Chọn ảnh cho thấy đồ là của bạn"
          onChange={(_uri, asset) => { if (!sending) { setPhoto(asset); setUploaded(''); } }}
        />
        {photo && (
          <Pressable accessibilityRole="button" disabled={sending} style={styles.refresh}
            onPress={() => { setPhoto(undefined); setUploaded(''); }}>
            <Text style={styles.link}>Gỡ ảnh minh chứng</Text>
          </Pressable>
        )}
      </FormField>
      <FormField ref={register('phone')} error={errors.phone} label="Số điện thoại (tùy chọn)"
        hint="Khi người nhặt chấp nhận, họ sẽ thấy số này hoặc email BKonnect của bạn nếu bạn để trống.">
        <FormTextInput accessibilityLabel="Số điện thoại" keyboardType="phone-pad" maxLength={22}
          editable={!sending} value={phone} onChangeText={value => { setPhone(value); setErrors({}); }}
          placeholder="Có thể để trống" />
      </FormField>
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <PrimaryButton label={sending ? 'Đang gửi…' : 'Gửi yêu cầu nhận đồ'} disabled={sending} onPress={send} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.background },
  outer: { padding: 16, paddingBottom: 32 },
  content: { width: '100%', maxWidth: 608, alignSelf: 'center', gap: 14 },
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radii.large, padding: 15, gap: 11 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  title: { color: colors.indigoDark, fontSize: 23, lineHeight: 30, fontWeight: '800' },
  heading: { color: colors.text, fontSize: 17, fontWeight: '800', flexShrink: 1 },
  meta: { color: colors.blueDark, fontWeight: '700', fontSize: 13 },
  body: { color: colors.text, fontSize: 14, lineHeight: 21 },
  caption: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  label: { color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.45 },
  details: { gap: 5, padding: 12, backgroundColor: colors.indigoTint, borderRadius: radii.medium },
  secret: { color: colors.warning, backgroundColor: colors.warningSoft, borderRadius: radii.medium, padding: 10, fontSize: 13, lineHeight: 19 },
  image: { width: '100%', height: 230, backgroundColor: colors.backgroundCool, borderRadius: radii.medium },
  refresh: { minHeight: 44, paddingHorizontal: 4, justifyContent: 'center' },
  link: { color: colors.blueDark, fontSize: 14, fontWeight: '700' },
  suggestion: { backgroundColor: colors.warningSoft, borderColor: '#FDE68A' },
  score: { color: colors.warning, fontSize: 19, fontWeight: '800' },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
});
