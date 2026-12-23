import type { ImagePickerAsset } from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View,
} from 'react-native';

import { AppHeader } from '@/components/app-header';
import { FormField, FormTextInput } from '@/components/form-field';
import { ImagePickerField } from '@/components/image-picker-field';
import { PrimaryButton } from '@/components/primary-button';
import { SecretToggle } from '@/components/secret-toggle';
import { SelectField } from '@/components/select-field';
import { colors, radii } from '@/constants/theme';
import { useAppState } from '@/features/app-state/app-state-context';
import {
  buildPostPayload, firstError, initialFields, localTimeFields, maskTimeField,
  type MasterData, type PostErrors, type PostFields, type PostType,
} from '@/features/posts/post-form';
import { photoFile } from '@/features/posts/photo-file';
import { PostReview } from '@/features/posts/post-review';
import { secretLabels } from '@/features/posts/secret-fields';
import { useFieldScroll } from '@/hooks/use-field-scroll';
import { apiFetch, client } from '@/services/apiService';
import type { FoundPost, LostReport, SecretField } from '@/types/domain';

function activity(kind: PostType) {
  router.navigate({ pathname: '/(tabs)/activity', params: { mode: kind } });
}

export default function CreateScreen() {
  const { type, editId } = useLocalSearchParams<{ type?: string; editId?: string }>();
  const kind = type === 'LOST' ? 'LOST' : 'FOUND';
  const [attempt, setAttempt] = useState(0);

  // Tab screens stay mounted. Start a fresh editor when the requested record or kind changes.
  return (
    <Editor
      key={[kind, editId, attempt].join(':')}
      kind={kind}
      editId={editId || ''}
      retry={() => setAttempt(current => current + 1)}
    />
  );
}

function Editor({ kind, editId, retry }: { kind: PostType; editId: string; retry: () => void }) {
  const { currentUser, refreshActivities } = useAppState();
  const lost = kind === 'LOST';
  const collection = lost ? '/lost-posts' : '/items';
  const endpoint = editId ? collection + '/' + encodeURIComponent(editId) : collection;
  const [master, setMaster] = useState<MasterData>();
  const [fields, setFields] = useState(() => initialFields());
  const [photo, setPhoto] = useState<ImagePickerAsset>();
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<PostErrors>({});
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const focused = useRef(false);
  const { scroll, content, register, showField } = useFieldScroll();

  useFocusEffect(useCallback(() => {
    focused.current = true;
    return () => { focused.current = false; };
  }, []));

  const userId = currentUser.id;
  useEffect(() => {
    let active = true;
    async function load() {
      const [choices, record] = await Promise.all([
        apiFetch<MasterData>('/master-data'),
        editId ? apiFetch<FoundPost | LostReport>(endpoint) : undefined,
      ]);
      if (!active) return;
      if (!choices.data) throw new Error(choices.message || 'Chưa tải được danh mục.');
      if (record) {
        const post = record.data;
        if (!post) throw new Error(record.message || 'Không tìm thấy bài đăng.');
        const owner = 'finderId' in post ? post.finderId : post.ownerId;
        if (owner !== userId || !['SEARCHING', 'OPEN'].includes(post.status)) {
          throw new Error('Bạn không thể sửa bài này.');
        }
        setFields(initialFields(post));
      }
      setMaster(choices.data);
    }
    load().catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'Không tải được bài đăng.');
    });
    return () => { active = false; };
  }, [editId, endpoint, userId]);

  function update(changes: Partial<PostFields>) {
    setFields(previous => ({ ...previous, ...changes }));
    setError('');
    setErrors({});
  }

  // Only found posts are public, so only they need the choice.
  function secretToggle(field: SecretField) {
    if (lost) return undefined;
    // Most buildings exist on one campus only, so hiding the campus hides the building too.
    const forced = field === 'building' && fields.secretFields.includes('campus');
    return (
      <SecretToggle
        label={secretLabels[field]}
        secret={forced || fields.secretFields.includes(field)}
        disabled={busy || forced}
        onChange={secret => update({
          secretFields: secret
            ? [...fields.secretFields, field]
            : fields.secretFields.filter(other => other !== field),
        })}
      />
    );
  }

  function cancelEdit() {
    router.setParams({ editId: '' });
    activity(kind);
  }

  function top() {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function review(open: boolean) {
    setReviewing(open);
    setError('');
    top();
  }

  async function submit() {
    if (!master || submitting.current) return;
    const { payload, errors: found } = buildPostPayload(kind, fields, master);
    const first = firstError(found);
    setErrors(found);
    if (first || !payload) {
      setReviewing(false);
      if (first) showField(first);
      return;
    }
    // A new post is shown once more before it is published. Edits are saved directly.
    if (!editId && !reviewing) return review(true);
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const url = photo ? await client.uploadPhoto(photoFile(photo)) : fields.imageUri;
      if (photo) {
        // Keep the uploaded URL for retries if the post itself fails.
        update({ imageUri: url });
        setPhoto(undefined);
      }
      const result = await apiFetch<{ id: string }>(endpoint, {
        method: editId ? 'PATCH' : 'POST',
        body: { ...payload, ...(lost ? { imageUri: url } : { imageUrl: url }) },
      });
      if (!result.data?.id) throw new Error(result.message || 'Chưa lưu được bài. Vui lòng thử lại.');
      // A failed refresh cannot undo a saved post. Do not ask the user to submit twice.
      setFields(initialFields());
      setReviewing(false);
      top();
      if (focused.current) {
        if (editId) router.setParams({ editId: '' });
        activity(kind);
      }
      void refreshActivities().catch(() => undefined);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không lưu được bài. Hãy kiểm tra kết nối.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const campus = master?.campuses.find(option => option.name === fields.campus);
  const heading = lost ? 'Báo mất đồ' : 'Báo nhặt đồ';
  return (
    <View style={styles.screen}>
      <AppHeader title={editId ? 'Sửa bài đăng' : 'Đăng tin'} subtitle="BKonnect" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.outer}>
          <View ref={content} style={styles.content}>
          {reviewing ? <PostReview kind={kind} fields={fields} /> : editId ? (
            <View style={styles.row}>
              <Text style={[styles.heading, styles.flex]}>{heading}</Text>
              <Pressable accessibilityRole="button" disabled={busy} onPress={cancelEdit} style={styles.action}>
                <Text style={styles.link}>Hủy chỉnh sửa</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.switch}>
              {(['LOST', 'FOUND'] as const).map(value => (
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: kind === value }}
                  disabled={busy}
                  key={value}
                  onPress={() => router.setParams({ type: value, editId: '' })}
                  style={[styles.tab, kind === value && styles.selectedTab]}>
                  <Text style={[styles.tabText, kind === value && styles.selectedLabel]}>
                    {value === 'LOST' ? 'Báo mất đồ' : 'Báo nhặt đồ'}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {!master && !error ? <ActivityIndicator accessibilityLabel="Đang tải danh mục" color={colors.indigo} /> : null}
          {master && !reviewing ? (
            <View pointerEvents={busy ? 'none' : 'auto'} style={styles.sections}>
              <View style={styles.info}>
                <Text style={styles.infoTitle}>{lost ? 'Bài tìm đồ của bạn là riêng tư' : 'Đăng tin để tìm chủ đồ'}</Text>
                <Text style={styles.infoText}>
                  {lost
                    ? 'Chỉ bạn xem được mô tả riêng. BKonnect gợi ý các bài nhặt tương tự trong mục Hoạt động.'
                    : 'Tên đồ vật luôn công khai. Với các mục khác, chạm vào nút bên cạnh để chọn Công khai hoặc Bí mật. Người xin nhận phải tự mô tả các mục bí mật để bạn so sánh. Chỉ người bạn chấp nhận mới xem được chúng.'}
                </Text>
              </View>
              <View style={styles.section}>
                <Text style={styles.heading}>Đồ vật</Text>
                <FormField ref={register('name')} error={errors.name} label="Tên đồ vật" required>
                  <FormTextInput
                    accessibilityLabel="Tên đồ vật" editable={!busy} maxLength={100}
                    value={fields.name} placeholder="Ví dụ, ví da màu đen"
                    onChangeText={name => update({ name })}
                  />
                </FormField>
                <FormField ref={register('category')} error={errors.category} label="Danh mục" required action={secretToggle('category')}>
                  <View style={styles.chips}>
                    {master.categories.map(({ name, code }) => (
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ checked: fields.category === name }}
                        key={code}
                        onPress={() => update({ category: name })}
                        style={[styles.chip, fields.category === name && styles.chipSelected]}>
                        <Text style={fields.category === name ? styles.link : styles.chipText}>{name}</Text>
                      </Pressable>
                    ))}
                  </View>
                </FormField>
                <FormField label="Màu sắc (tùy chọn)" action={secretToggle('color')}>
                  <FormTextInput
                    accessibilityLabel="Màu sắc" editable={!busy} maxLength={50}
                    placeholder="Ví dụ, đen" value={fields.color}
                    onChangeText={color => update({ color })}
                  />
                </FormField>
              </View>

              <View style={styles.section}>
                <Text style={styles.heading}>{lost ? 'Lần cuối thấy đồ' : 'Nơi nhặt được đồ'}</Text>
                <FormField ref={register('campus')} error={errors.campus} label="Cơ sở" required action={secretToggle('campus')}>
                  <SelectField
                    title="Chọn cơ sở" placeholder="Chọn cơ sở" value={fields.campus}
                    options={master.campuses.map(option => option.name)}
                    onChange={name => {
                      if (name !== fields.campus) update({ campus: name, building: '' });
                    }}
                  />
                </FormField>
                {campus ? (
                  <FormField ref={register('building')} error={errors.building} label="Tòa nhà hoặc khu vực" required action={secretToggle('building')}>
                    <SelectField
                      title="Chọn tòa nhà" placeholder="Chọn tòa nhà" value={fields.building}
                      options={campus.buildings.map(option => option.name)}
                      onChange={building => update({ building })}
                    />
                  </FormField>
                ) : null}
                <FormField ref={register('room')} error={errors.room}
                  label={lost ? 'Vị trí khác có thể đã mất (tùy chọn)' : 'Phòng hoặc vị trí cụ thể'} required={!lost}
                  action={secretToggle('room')}>
                  <FormTextInput
                    accessibilityLabel={lost ? 'Vị trí khác có thể đã mất' : 'Phòng hoặc vị trí cụ thể'}
                    editable={!busy} maxLength={300} value={fields.room}
                    placeholder={lost ? 'Tòa H2, thư viện, căn tin' : 'Phòng 302, bàn cạnh cửa sổ'}
                    onChangeText={room => update({ room })}
                  />
                </FormField>
                {!lost ? (
                  <View style={styles.row}>
                    <Text style={[styles.hint, styles.flex]}>Thời gian nhặt được</Text>
                    {secretToggle('foundAt')}
                  </View>
                ) : null}
                {lost ? (
                  <View style={styles.row}>
                    <Text style={[styles.hint, styles.flex]}>
                      Không nhớ chính xác? Bật để nhập khoảng thời gian có thể đã mất.
                    </Text>
                    <Switch accessibilityLabel="Nhập khoảng thời gian" value={fields.hasRange} disabled={busy}
                      onValueChange={hasRange => update({ hasRange })} />
                  </View>
                ) : null}
                <TimeFields ref={register('time')} error={errors.time} label={lost && fields.hasRange ? 'Từ' : ''}
                  day={fields.day} time={fields.time} editable={!busy}
                  onChange={({ day = fields.day, time = fields.time }) => update({ day, time })} />
                {lost && fields.hasRange ? (
                  <TimeFields ref={register('until')} error={errors.until} label="Đến"
                    day={fields.untilDay} time={fields.untilTime} editable={!busy}
                    onChange={({ day = fields.untilDay, time = fields.untilTime }) =>
                      update({ untilDay: day, untilTime: time })} />
                ) : null}
                <View style={styles.row}>
                  <Text style={[styles.hint, styles.flex]}>Ngày/tháng/năm và giờ địa phương (24 giờ).</Text>
                  <Pressable accessibilityRole="button" onPress={() => {
                    const now = localTimeFields(new Date());
                    // With a range, now is the latest it can have been lost.
                    update(lost && fields.hasRange ? { untilDay: now.day, untilTime: now.time } : now);
                  }} style={styles.action}>
                    <Text style={styles.link}>Dùng giờ hiện tại</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.section}>
                {!lost ? (
                  <FormField ref={register('custody')} error={errors.custody} label="Nơi giữ đồ hiện tại" required action={secretToggle('holdingStatus')}
                    hint="Người xin nhận không phải trả lời mục này. Người được chấp nhận luôn thấy nơi giữ đồ.">
                    <SelectField
                      title="Nơi giữ đồ hiện tại" placeholder="Chọn nơi giữ đồ" value={fields.custody}
                      options={master.holdingStatuses.map(option => option.name)}
                      onChange={custody => update({ custody })}
                    />
                  </FormField>
                ) : null}
                <FormField label={lost ? 'Mô tả riêng (tùy chọn)' : 'Mô tả công khai (tùy chọn)'}>
                  <FormTextInput
                    accessibilityLabel={lost ? 'Mô tả riêng' : 'Mô tả công khai'}
                    editable={!busy} value={fields.description} maxLength={1000} multiline
                    placeholder={lost ? 'Ghi chú đặc điểm để bạn đối chiếu về sau' : 'Mô tả ngắn, không tiết lộ dấu hiệu riêng'}
                    onChangeText={description => update({ description })}
                  />
                </FormField>
                {!lost ? (
                  <FormField label="Mô tả bí mật (tùy chọn)"
                    hint="Chỉ bạn và người được chấp nhận xem được. Người xin nhận chỉ biết là có mô tả này.">
                    <FormTextInput
                      accessibilityLabel="Mô tả bí mật" editable={!busy} maxLength={1000} multiline
                      value={fields.secretDescription} placeholder="Ví dụ, 5 triệu đồng trong phong bì trắng"
                      onChangeText={secretDescription => update({ secretDescription })}
                    />
                  </FormField>
                ) : null}
                <FormField label="Ảnh minh họa (tùy chọn)" action={secretToggle('image')}>
                  <Text style={styles.hint}>
                    {'Ai có đường dẫn cũng có thể xem ảnh. Hãy che thông tin cá nhân và không đăng bằng chứng riêng.' +
                      (lost ? '' : ' Nếu chọn Bí mật, app chỉ đưa ảnh cho người được chấp nhận.')}
                  </Text>
                  <ImagePickerField
                    imageUri={fields.imageUri}
                    onChange={(imageUri, asset) => {
                      setPhoto(asset);
                      update({ imageUri });
                    }}
                  />
                  {fields.imageUri ? (
                    <Pressable accessibilityRole="button" onPress={() => {
                      setPhoto(undefined);
                      update({ imageUri: '' });
                    }} style={styles.action}>
                      <Text style={styles.link}>Gỡ ảnh khỏi bài</Text>
                    </Pressable>
                  ) : null}
                </FormField>
              </View>
            </View>
          ) : null}
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {master ? (
            <PrimaryButton
              label={busy ? 'Đang lưu…' : editId ? 'Lưu thay đổi' : !reviewing ? 'Xem lại trước khi đăng'
                : lost ? 'Đăng bài báo mất' : 'Đăng bài nhặt đồ'}
              disabled={busy} onPress={submit} style={styles.submit}
              icon={busy ? <ActivityIndicator color={colors.white} /> : null}
            />
          ) : error ? <PrimaryButton label="Thử lại" onPress={retry} /> : null}
          {reviewing ? (
            <PrimaryButton label="Quay lại chỉnh sửa" tone="secondary" disabled={busy} onPress={() => review(false)} />
          ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function TimeFields({ ref, label, day, time, error, editable, onChange }: {
  ref: Ref<View>;
  label: string;
  day: string;
  time: string;
  error?: string;
  editable: boolean;
  onChange: (value: { day?: string; time?: string }) => void;
}) {
  const name = (part: string) => label ? label + ' ' + part : part.charAt(0).toUpperCase() + part.slice(1);
  return (
    <FormField ref={ref} error={error} label={name('ngày, giờ')} required>
      <View style={styles.row}>
        <View style={styles.flex}>
          <FormTextInput
            accessibilityLabel={name('ngày')} editable={editable} value={day}
            inputMode="numeric" maxLength={10} placeholder="DD/MM/YYYY"
            onChangeText={value => onChange({ day: maskTimeField(value, true) })}
          />
        </View>
        <View style={styles.flex}>
          <FormTextInput
            accessibilityLabel={name('giờ')} editable={editable} value={time}
            inputMode="numeric" maxLength={5} placeholder="HH:mm"
            onChangeText={value => onChange({ time: maskTimeField(value, false) })}
          />
        </View>
      </View>
    </FormField>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.backgroundCool },
  outer: { padding: 16, paddingBottom: 40 },
  content: { width: '100%', maxWidth: 608, alignSelf: 'center', gap: 14 },
  sections: { gap: 14 },
  section: {
    gap: 14, padding: 16, borderWidth: 1, borderColor: colors.border, borderRadius: radii.large,
    backgroundColor: colors.card,
  },
  row: { alignItems: 'center', flexDirection: 'row', gap: 10 },
  switch: { flexDirection: 'row', gap: 4, borderRadius: 13, padding: 4, backgroundColor: colors.indigoSoft },
  tab: { alignItems: 'center', borderRadius: 10, flex: 1, justifyContent: 'center', minHeight: 44 },
  selectedTab: { backgroundColor: colors.indigo },
  tabText: { color: colors.indigo, fontWeight: '700', fontSize: 14 },
  selectedLabel: { color: colors.white },
  info: { backgroundColor: colors.blueSoft, borderRadius: 12, padding: 14, gap: 5 },
  infoTitle: { fontWeight: '800', fontSize: 14, color: colors.blueDark },
  infoText: { fontSize: 13, lineHeight: 19, color: colors.text },
  heading: { fontSize: 17, fontWeight: '800', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: colors.backgroundCool, borderColor: colors.borderStrong, borderWidth: 1,
    borderRadius: radii.pill, justifyContent: 'center', minHeight: 42, paddingHorizontal: 12,
  },
  chipSelected: { borderColor: colors.indigo, backgroundColor: colors.indigoTint },
  chipText: { color: colors.text, fontSize: 13 },
  link: { color: colors.indigo, fontWeight: '700', fontSize: 13 },
  action: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  hint: { fontSize: 12, lineHeight: 18, color: colors.textMuted },
  submit: { backgroundColor: colors.indigo, borderRadius: 12 },
  error: { backgroundColor: colors.dangerSoft, color: colors.danger, padding: 12, borderRadius: 10, fontSize: 14 },
});
