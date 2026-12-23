import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, radii } from '@/constants/theme';

type SecretToggleProps = {
  label: string;
  secret: boolean;
  onChange: (secret: boolean) => void;
  disabled?: boolean;
};

// Says who can see one detail of a found post. Tap to switch.
export function SecretToggle({ label, secret, onChange, disabled }: SecretToggleProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={'Giữ bí mật: ' + label}
      accessibilityState={{ checked: secret, disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => onChange(!secret)}
      style={({ pressed }) => [styles.pill, secret && styles.secret, (pressed || disabled) && styles.dim]}>
      <Text style={[styles.text, secret && styles.secretText]}>{secret ? '◆ Bí mật' : 'Công khai'}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    backgroundColor: colors.successSoft, borderColor: colors.success, borderRadius: radii.pill, borderWidth: 1,
    justifyContent: 'center', minHeight: 30, paddingHorizontal: 11,
  },
  secret: { backgroundColor: colors.warningSoft, borderColor: colors.warning },
  text: { color: '#047857', fontSize: 12, fontWeight: '700' },
  secretText: { color: colors.warning },
  dim: { opacity: 0.6 },
});
