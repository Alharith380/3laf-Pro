import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/shared/theme';

export function DataRow({ label, value, danger }: { label: string; value: React.ReactNode; danger?: boolean }) {
  return <View style={styles.row}><Text style={styles.label}>{label}</Text><Text style={[styles.value, danger && styles.danger]}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 14, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: colors.line },
  label: { color: colors.muted, fontSize: 13 , fontFamily: 'IBMPlexSansArabic'},
  value: { color: colors.text, fontSize: 13, fontFamily: 'IBMPlexSansArabic', fontWeight: '700', textAlign: 'left', flexShrink: 1 },
  danger: { color: colors.red },
});
