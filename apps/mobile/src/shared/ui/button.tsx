import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, ViewStyle } from 'react-native';
import { colors, radius, shadow } from '@/shared/theme';

type Props = React.ComponentProps<typeof Pressable> & {
  title: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  compact?: boolean;
  style?: ViewStyle;
};

export function Button({ title, variant = 'primary', loading, compact, disabled, style, ...props }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        compact && styles.compact,
        styles[variant],
        (disabled || loading) && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
      {...props}
    >
      {loading ? <ActivityIndicator color={variant === 'primary' ? colors.paper : colors.green} /> : <Text style={[styles.text, variant === 'primary' && styles.primaryText]}>{title}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: 52, borderRadius: radius.pill, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  compact: { minHeight: 40, paddingHorizontal: 16 },
  primary: { backgroundColor: colors.green, borderColor: colors.green, ...shadow },
  secondary: { backgroundColor: colors.paper, borderColor: colors.line },
  danger: { backgroundColor: colors.redSoft, borderColor: colors.red },
  ghost: { backgroundColor: 'transparent', borderColor: 'transparent' },
  disabled: { opacity: 0.5 },
  pressed: { transform: [{ scale: 0.98 }] },
  text: { color: colors.green, fontSize: 15, fontFamily: 'IBMPlexSansArabic', fontWeight: '800' },
  primaryText: { color: colors.paper },
});
