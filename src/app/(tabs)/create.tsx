import { File as ExpoFile } from 'expo-file-system';
import type { ImagePickerAsset } from 'expo-image-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';

import { AppHeader } from '@/components/app-header';
import { FormField, FormTextInput } from '@/components/form-field';
import { ImagePickerField } from '@/components/image-picker-field';
import { PrimaryButton } from '@/components/primary-button';
import { SelectField } from '@/components/select-field';
import { colors, radii } from '@/constants/theme';
import { useAppState } from '@/features/app-state/app-state-context';
import {
  buildPostPayload, initialFields, localTimeFields, maskTimeField,
  type MasterData, type PostFields, type PostType,
} from '@/features/posts/post-form';
import { apiFetch, client } from '@/services/apiService';
import type { FoundPost, LostReport } from '@/types/domain';

function photoFile(asset: ImagePickerAsset) {
  try {
    // Expo fetch needs a readable File, not just a local URI and metadata.
    const file = Platform.OS === 'web' ? asset.file : new ExpoFile(asset.uri);
    if (file?.size) return file;
  } catch {
    // The picker cache may have been cleared before submission.
  }
  throw new Error('Không đọc được tệp ảnh. Hãy chọn lại ảnh từ thư viện.');
}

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
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const focused = useRef(false);
  const scroll = useRef<ScrollView>(null);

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
  }

  function cancelEdit() {
    router.setParams({ editId: '' });
    activity(kind);
  }

  async function submit() {
    if (!master || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const payload = buildPostPayload(kind, fields, master);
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
      scroll.current?.scrollTo({ y: 0, animated: false });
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
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {editId ? (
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
          {master ? (
            <View pointerEvents={busy ? 'none' : 'auto'} style={styles.sections}>
              <View style={styles.info}>
                <Text style={styles.infoTitle}>{lost ? 'Bài tìm đồ của bạn là riêng tư' : 'Đăng tin để tìm chủ đồ'}</Text>
                <Text style={styles.infoText}>
                  {lost
                    ? 'Chỉ bạn xem được mô tả riêng. BKonnect gợi ý các bài nhặt tương tự trong mục Hoạt động.'
                    : 'Mọi người dùng có thể xem bài này. Giữ lại một đặc điểm riêng để đối chiếu khi có người xin nhận.'}
                </Text>
              </View>
              <View style={styles.section}>
                <Text style={styles.heading}>Đồ vật</Text>
                <FormField label="Tên đồ vật" required>
                  <FormTextInput
                    accessibilityLabel="Tên đồ vật" editable={!busy} maxLength={100}
                    value={fields.name} placeholder="Ví dụ, ví da màu đen"
                    onChangeText={name => update({ name })}
                  />
                </FormField>
                <FormField label="Danh mục" required>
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
                <FormField label="Màu sắc">
                  <FormTextInput
                    accessibilityLabel="Màu sắc" editable={!busy} maxLength={50}
                    placeholder="Ví dụ, đen" value={fields.color}
                    onChangeText={color => update({ color })}
                  />
                </FormField>
              </View>

              <View style={styles.section}>
                <Text style={styles.heading}>{lost ? 'Lần cuối thấy đồ' : 'Nơi nhặt được đồ'}</Text>
                <FormField label="Cơ sở" required>
                  <SelectField
                    title="Chọn cơ sở" placeholder="Chọn cơ sở" value={fields.campus}
                    options={master.campuses.map(option => option.name)}
                    onChange={name => {
                      if (name !== fields.campus) update({ campus: name, building: '' });
                    }}
                  />
                </FormField>
                {campus ? (
                  <FormField label="Tòa nhà hoặc khu vực" required>
                    <SelectField
                      title="Chọn tòa nhà" placeholder="Chọn tòa nhà" value={fields.building}
                      options={campus.buildings.map(option => option.name)}
                      onChange={building => update({ building })}
                    />
                  </FormField>
                ) : null}
                <FormField label={lost ? 'Vị trí khác có thể đã mất' : 'Phòng hoặc vị trí cụ thể'} required={!lost}>
                  <FormTextInput
                    accessibilityLabel={lost ? 'Vị trí khác có thể đã mất' : 'Phòng hoặc vị trí cụ thể'}
                    editable={!busy} maxLength={300} value={fields.room}
                    placeholder={lost ? 'Tòa H2, thư viện, căn tin' : 'Phòng 302, bàn cạnh cửa sổ'}
                    onChangeText={room => update({ room })}
                  />
                </FormField>
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <FormField label="Ngày" required>
                      <FormTextInput
                        accessibilityLabel="Ngày" editable={!busy} value={fields.day}
                        inputMode="numeric" maxLength={10} placeholder="DD/MM/YYYY"
                        onChangeText={value => update({ day: maskTimeField(value, true) })}
                      />
                    </FormField>
                  </View>
                  <View style={styles.flex}>
                    <FormField label="Giờ" required>
                      <FormTextInput
                        accessibilityLabel="Giờ" editable={!busy} value={fields.time}
                        inputMode="numeric" maxLength={5} placeholder="HH:mm"
                        onChangeText={value => update({ time: maskTimeField(value, false) })}
                      />
                    </FormField>
                  </View>
                </View>
                <View style={styles.row}>
                  <Text style={[styles.hint, styles.flex]}>Ngày/tháng/năm và giờ địa phương (24 giờ).</Text>
                  <Pressable accessibilityRole="button" onPress={() => update(localTimeFields(new Date()))} style={styles.action}>
                    <Text style={styles.link}>Dùng giờ hiện tại</Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.section}>
                {!lost ? (
                  <FormField label="Nơi giữ đồ hiện tại" required>
                    <SelectField
                      title="Nơi giữ đồ hiện tại" placeholder="Chọn nơi giữ đồ" value={fields.custody}
                      options={master.holdingStatuses.map(option => option.name)}
                      onChange={custody => update({ custody })}
                    />
                  </FormField>
                ) : null}
                <FormField label={lost ? 'Mô tả riêng' : 'Mô tả công khai'}>
                  <FormTextInput
                    accessibilityLabel={lost ? 'Mô tả riêng' : 'Mô tả công khai'}
                    editable={!busy} value={fields.description} maxLength={1000} multiline
                    placeholder={lost ? 'Ghi chú đặc điểm để bạn đối chiếu về sau' : 'Mô tả ngắn, không tiết lộ dấu hiệu riêng'}
                    onChangeText={description => update({ description })}
                  />
                </FormField>
                <FormField label="Ảnh minh họa (tùy chọn)">
                  <Text style={styles.hint}>
                    Ai có đường dẫn cũng có thể xem ảnh. Hãy che thông tin cá nhân và không đăng bằng chứng riêng.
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
              label={busy ? 'Đang lưu…' : editId ? 'Lưu thay đổi' : lost ? 'Đăng bài báo mất' : 'Đăng bài nhặt đồ'}
              disabled={busy} onPress={submit} style={styles.submit}
              icon={busy ? <ActivityIndicator color={colors.white} /> : null}
            />
          ) : error ? <PrimaryButton label="Thử lại" onPress={retry} /> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.backgroundCool },
  content: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, gap: 14, paddingBottom: 40 },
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
