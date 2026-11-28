import React from 'react';
import { StyleSheet, Text, TextProps } from 'react-native';
import { formatMoney } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

type Props = TextProps & { cents: number; negative?: boolean };

export function MoneyText({ cents, negative, style, ...props }: Props) {
  return <Text {...props} style={[styles.text, negative && styles.negative, style]}>{formatMoney(cents)}</Text>;
}

const styles = StyleSheet.create({
  text: { color: colors.green, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'},
  negative: { color: colors.red },
});
