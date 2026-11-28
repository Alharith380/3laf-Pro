import React from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useAuthStore } from '@/features/auth/application/auth-store';
import { Button } from '@/shared/ui/button';
import { colors } from '@/shared/theme';

export default function Frozen() {
  const router = useRouter();
  const logout = useAuthStore((state) => state.logout);
  return <View style={styles.screen}><Text style={styles.mark}>!</Text><Text style={styles.title}>حسابك مجمَّد، يرجى التواصل مع الإدارة</Text><Text style={styles.body}>لا يمكن تنفيذ أي عملية على الحساب حتى رفع التجميد من الإدارة.</Text><Button title="تسجيل الخروج" variant="secondary" onPress={() => logout().then(() => router.replace('/login'))} /></View>;
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.ivory, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 18 }, mark: { color: colors.red, fontSize: 58, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, title: { color: colors.text, fontSize: 23, fontFamily: 'IBMPlexSansArabic', fontWeight: '900', textAlign: 'center' }, body: { color: colors.muted, textAlign: 'center', lineHeight: 23 } });
