import React from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useAuthStore } from '@/features/auth/application/auth-store';
import { Button } from '@/shared/ui/button';
import { colors } from '@/shared/theme';

export default function PendingApproval() {
  const router = useRouter();
  const logout = useAuthStore((state) => state.logout);
  return <View style={styles.screen}><Text style={styles.mark}>◇</Text><Text style={styles.title}>طلبك بانتظار موافقة مدير المكتب</Text><Text style={styles.body}>سنشعرك فور تفعيل الحساب. يمكنك إغلاق التطبيق والعودة لاحقاً.</Text><Button title="تسجيل الخروج" variant="secondary" onPress={() => logout().then(() => router.replace('/login'))} /></View>;
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.ivory, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 18 }, mark: { color: colors.goldDark, fontSize: 58 , fontFamily: 'IBMPlexSansArabic'}, title: { color: colors.text, fontSize: 24, fontFamily: 'IBMPlexSansArabic', fontWeight: '900', textAlign: 'center' }, body: { color: colors.muted, textAlign: 'center', lineHeight: 23 } });
