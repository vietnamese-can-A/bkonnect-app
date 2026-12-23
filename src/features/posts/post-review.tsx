import { Image, StyleSheet, Text, View } from 'react-native';

import { colors, radii } from '@/constants/theme';
import type { PostFields, PostType } from '@/features/posts/post-form';
import { secretLabels } from '@/features/posts/secret-fields';
import type { SecretField } from '@/types/domain';

// Everything about to be published, with what stays secret, before the user confirms.
export function PostReview({ kind, fields }: { kind: PostType; fields: PostFields }) {
  const lost = kind === 'LOST';
  const start = fields.day + ' ' + fields.time;
  const rows: { label: string; value: string; field?: SecretField }[] = [
    { label: 'Tên đồ vật', value: fields.name.trim() },
    { label: secretLabels.category, value: fields.category, field: 'category' },
    { label: secretLabels.color, value: fields.color.trim(), field: 'color' },
    { label: secretLabels.campus, value: fields.campus, field: 'campus' },
    { label: secretLabels.building, value: fields.building, field: 'building' },
    { label: lost ? 'Vị trí khác có thể đã mất' : secretLabels.room, value: fields.room.trim(), field: 'room' },
    {
      label: lost ? 'Thời gian mất' : 'Thời gian nhặt được',
      value: lost && fields.hasRange ? start + ' đến ' + fields.untilDay + ' ' + fields.untilTime : start,
      field: 'foundAt',
    },
    ...(lost ? [] : [{ label: secretLabels.holdingStatus, value: fields.custody, field: 'holdingStatus' as const }]),
    { label: lost ? 'Mô tả riêng' : 'Mô tả công khai', value: fields.description.trim() },
  ];
  // The server hides the building whenever the campus is secret.
  const isSecret = (field?: SecretField) => !lost && !!field &&
    (fields.secretFields.includes(field) || (field === 'building' && fields.secretFields.includes('campus')));
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>Xem lại trước khi đăng</Text>
      <Text style={styles.note}>
        {lost
          ? 'Bài báo mất là riêng tư. Chỉ bạn xem được.'
          : 'Mọi người thấy các mục không có nhãn Bí mật. Bạn vẫn sửa được bài sau khi đăng.'}
      </Text>
      {rows.filter(row => row.value).map(row => (
        <View key={row.label} style={styles.row}>
          <Text style={styles.label}>
            {row.label}{isSecret(row.field) && <Text style={styles.secret}>  ◆ Bí mật</Text>}
          </Text>
          <Text style={styles.value}>{row.value}</Text>
        </View>
      ))}
      {!lost && !!fields.secretDescription.trim() && (
        <View style={styles.row}>
          <Text style={styles.label}>Mô tả<Text style={styles.secret}>  ◆ Bí mật</Text></Text>
          <Text style={styles.value}>{fields.secretDescription.trim()}</Text>
        </View>
      )}
      <View style={styles.row}>
        <Text style={styles.label}>
          Ảnh{!!fields.imageUri && isSecret('image') && <Text style={styles.secret}>  ◆ Bí mật</Text>}
        </Text>
        {fields.imageUri
          ? <Image source={{ uri: fields.imageUri }} accessibilityLabel="Ảnh sẽ đăng" resizeMode="contain" style={styles.image} />
          : <Text style={styles.value}>Không có</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card, borderColor: colors.border, borderRadius: radii.large, borderWidth: 1,
    gap: 12, padding: 16,
  },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  note: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  row: { borderTopColor: colors.border, borderTopWidth: 1, gap: 4, paddingTop: 10 },
  label: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  secret: { color: colors.warning, fontWeight: '800' },
  value: { color: colors.text, fontSize: 15, lineHeight: 21 },
  image: { backgroundColor: colors.backgroundCool, borderRadius: radii.medium, height: 200, width: '100%' },
});
