import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { colors, radii } from '@/constants/theme';
import { apiFetch } from '@/services/apiService';

// The server signs a link for the claimant and the finder only. It expires after five minutes,
// so ask for it when the user wants to look, not when the list loads.
export function ProofPhoto({ claimId }: { claimId: string }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    setError('');
    const result = await apiFetch<{ url: string }>('/claims/' + claimId + '/photo');
    if (result.data) setUrl(result.data.url);
    else setError(result.message || 'Chưa mở được ảnh minh chứng.');
    setBusy(false);
  }
  return (
    <View style={styles.wrap}>
      {url ? (
        <Image source={{ uri: url }} accessibilityLabel="Ảnh minh chứng" resizeMode="contain" style={styles.image}
          onError={() => { setUrl(''); setError('Chưa tải được ảnh. Hãy mở lại.'); }} />
      ) : (
        <PrimaryButton label={busy ? 'Đang mở ảnh…' : 'Xem ảnh minh chứng'} tone="secondary" disabled={busy}
          onPress={() => void open()} />
      )}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  image: { backgroundColor: colors.card, borderRadius: radii.medium, height: 260, width: '100%' },
  error: { color: colors.danger, fontSize: 13 },
});
