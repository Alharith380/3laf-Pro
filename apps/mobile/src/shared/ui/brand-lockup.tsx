import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/shared/theme';

export function BrandLockup({ inverse = false }: { inverse?: boolean }) {
  return (
    <View style={styles.row}>
      <Image
        accessibilityLabel="شعار 3LAF PRO"
        source={require('../../../assets/brand/logo-mark.png')}
        resizeMode="cover"
        style={styles.mark}
      />
      <View style={styles.wordmark}>
        <Text style={[styles.name, inverse && styles.inverseName]}>3LAF</Text>
        <Text style={styles.pro}>PRO</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mark: { width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.paper },
  wordmark: { alignItems: 'flex-start' },
  name: { color: colors.forest, fontSize: 23, lineHeight: 27, fontFamily: 'IBMPlexSansArabic', fontWeight: '900', letterSpacing: 0.5, writingDirection: 'ltr' },
  inverseName: { color: colors.paper },
  pro: { color: colors.goldDark, fontSize: 12, lineHeight: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900', letterSpacing: 2, writingDirection: 'ltr' },
});
