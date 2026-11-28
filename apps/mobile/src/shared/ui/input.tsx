import React from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { colors, radius } from '@/shared/theme';

type Props = TextInputProps & { label?: string; error?: string; hint?: string };

export function Input({ label, error, hint, style, ...props }: Props) {
  return (
    <View style={styles.wrap}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        style={[styles.input, !!error && styles.inputError, style]}
        {...props}
      />
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { color: colors.text, fontSize: 13, fontFamily: 'IBMPlexSansArabic', fontWeight: '700' },
  input: { minHeight: 52, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: radius.md, backgroundColor: colors.paper, color: colors.text, paddingHorizontal: 16, fontSize: 15, fontFamily: 'IBMPlexSansArabic', textAlign: 'right' },
  inputError: { borderColor: colors.red },
  error: { color: colors.red, fontSize: 12 , fontFamily: 'IBMPlexSansArabic'},
  hint: { color: colors.muted, fontSize: 11 , fontFamily: 'IBMPlexSansArabic'},
});
