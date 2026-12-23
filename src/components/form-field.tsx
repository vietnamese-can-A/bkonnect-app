import type { PropsWithChildren, ReactNode, Ref } from 'react';
import { StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { colors, radii } from '@/constants/theme';

type FormFieldProps = PropsWithChildren<{
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  ref?: Ref<View>;
  action?: ReactNode;
}>;

export function FormField({ label, required = false, hint, error, action, ref, children }: FormFieldProps) {
  return (
    <View ref={ref} style={[styles.field, !!error && styles.invalid]}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>
          {label} {required && <Text style={styles.required}>*</Text>}
        </Text>
        {action}
      </View>
      {children}
      {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

export function FormTextInput(props: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={colors.textSubtle}
      {...props}
      style={[styles.input, props.multiline && styles.multiline, props.style]}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 6,
  },
  labelRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
  },
  label: {
    flexShrink: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  // The border marks the whole field because some fields are lists or chips, not text inputs.
  invalid: {
    borderLeftColor: colors.danger,
    borderLeftWidth: 3,
    paddingLeft: 10,
  },
  error: {
    color: colors.danger,
    fontSize: 13,
    lineHeight: 18,
  },
  required: {
    color: colors.danger,
  },
  hint: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
  input: {
    backgroundColor: colors.backgroundCool,
    borderColor: colors.border,
    borderRadius: radii.small,
    borderWidth: 1,
    color: colors.text,
    fontSize: 14,
    minHeight: 46,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  multiline: {
    minHeight: 104,
    textAlignVertical: 'top',
  },
});
