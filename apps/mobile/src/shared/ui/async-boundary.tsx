import React from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { mapErrorCode } from '@/shared/lib/error-map';
import { colors } from '@/shared/theme';

type Props = {
  loading?: boolean;
  error?: unknown;
  isEmpty?: boolean;
  onRetry?: () => void;
  emptyTitle?: string;
  children: React.ReactNode;
  refreshing?: boolean;
};

export function AsyncBoundary({ loading, error, isEmpty, onRetry, emptyTitle, children, refreshing }: Props) {
  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={colors.green} /><Text style={styles.muted}>جارٍ التحميل…</Text></View>;
  if (error) {
    const code = (error as { code?: string })?.code;
    return <View style={styles.center}><Text style={styles.error}>{mapErrorCode(code)}</Text>{onRetry ? <Button title="إعادة المحاولة" onPress={onRetry} variant="secondary" /> : null}</View>;
  }
  if (isEmpty) return <ScrollView refreshControl={refreshing ? <RefreshControl refreshing={refreshing} onRefresh={onRetry} tintColor={colors.green} /> : undefined}><EmptyState title={emptyTitle} /></ScrollView>;
  return <ScrollView refreshControl={refreshing ? <RefreshControl refreshing={refreshing} onRefresh={onRetry} tintColor={colors.green} /> : undefined} contentContainerStyle={styles.content}>{children}</ScrollView>;
}

const styles = StyleSheet.create({
  center: { minHeight: 260, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  content: { padding: 16, paddingBottom: 36 },
  error: { color: colors.red, textAlign: 'center', fontSize: 15, fontFamily: 'IBMPlexSansArabic', fontWeight: '700' },
  muted: { color: colors.muted },
});
