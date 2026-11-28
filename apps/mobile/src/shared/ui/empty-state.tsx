import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Button } from '@/shared/ui/button';
import { colors } from '@/shared/theme';

export function EmptyState({ title = 'لا توجد بيانات لعرضها', description, action, onAction }: { title?: string; description?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.mark}>◇</Text>
      <Text style={styles.title}>{title}</Text>
      {description ? <Text style={styles.description}>{description}</Text> : null}
      {action && onAction ? <Button title={action} onPress={onAction} variant="secondary" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 42, paddingHorizontal: 24, gap: 10 },
  mark: { color: colors.goldDark, backgroundColor: colors.sand, width: 58, height: 58, borderRadius: 29, textAlign: 'center', textAlignVertical: 'center', fontSize: 30, fontFamily: 'IBMPlexSansArabic', overflow: 'hidden' },
  title: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '800' },
  description: { color: colors.muted, textAlign: 'center', lineHeight: 21 },
});
