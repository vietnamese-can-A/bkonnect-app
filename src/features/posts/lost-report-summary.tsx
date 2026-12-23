import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { LostReportStatusBadge } from '@/components/status-badge';
import { colors, radii } from '@/constants/theme';
import type { LostReport } from '@/types/domain';
import { formatPeriod } from '@/utils/date';

// Everything the owner wrote. Also the only way to read a report that is closed and cannot be edited.
export function LostReportSummary({ report }: { report: LostReport }) {
  const [badImage, setBadImage] = useState('');
  const places = [...new Set([report.campus, ...report.possibleLocations].filter(Boolean))].join(' · ');
  return (
    <View style={styles.card}>
      {!!report.imageUri && report.imageUri !== badImage && (
        <Image source={{ uri: report.imageUri }} accessibilityLabel={report.itemName} resizeMode="contain"
          onError={() => setBadImage(report.imageUri ?? '')} style={styles.image} />
      )}
      <View style={styles.row}>
        <Text accessibilityRole="header" style={styles.title}>{report.itemName}</Text>
        <LostReportStatusBadge status={report.status} />
      </View>
      <Text style={styles.meta}>{[report.category, report.color].filter(Boolean).join(' · ')}</Text>
      <Text style={styles.label}>ĐỊA ĐIỂM VÀ THỜI GIAN MẤT</Text>
      <Text style={styles.body}>{places}</Text>
      <Text style={styles.body}>{formatPeriod(report.lostAt, report.lostUntil)}</Text>
      {!!report.privateDescription && (
        <>
          <Text style={styles.label}>MÔ TẢ RIÊNG</Text>
          <Text style={styles.body}>{report.privateDescription}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card, borderColor: colors.border, borderRadius: radii.large, borderWidth: 1,
    gap: 8, padding: 15,
  },
  image: { backgroundColor: colors.backgroundCool, borderRadius: radii.medium, height: 200, width: '100%' },
  row: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  title: { color: colors.indigoDark, flex: 1, fontSize: 19, fontWeight: '800' },
  meta: { color: colors.blueDark, fontSize: 13, fontWeight: '700' },
  label: { color: colors.textMuted, fontSize: 11, fontWeight: '700', letterSpacing: 0.4, marginTop: 4 },
  body: { color: colors.text, fontSize: 14, lineHeight: 21 },
});
