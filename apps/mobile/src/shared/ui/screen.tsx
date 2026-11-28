import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/shared/theme';

export function Screen({ children }: { children: React.ReactNode }) {
  return <View style={styles.screen}>{children}</View>;
}

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return <View style={styles.header}><Text style={styles.title}>{title}</Text>{subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}</View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.paper },
  title: { color: colors.text, fontSize: 23, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  subtitle: { color: colors.muted, fontSize: 13, fontFamily: 'IBMPlexSansArabic', lineHeight: 20, marginTop: 3 },
});
