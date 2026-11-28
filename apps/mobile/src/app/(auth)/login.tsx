import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { BrandLockup } from '@/shared/ui/brand-lockup';
import { useLogin } from '@/features/auth/application/use-auth';
import { mapErrorCode } from '@/shared/lib/error-map';
import { colors, radius, shadow } from '@/shared/theme';

/** Seeded accounts on the live NestJS backend — the old 099… mock phones are gone. */
const demoAccounts = [
  { label: 'مالك', phone: '+966500000001' },
  { label: 'مدير مكتب', phone: '+966500000002' },
  { label: 'مالية', phone: '+966500000003' },
  { label: 'تاجر', phone: '+966500000011' },
  { label: 'مجرشة', phone: '+966500000012' },
  { label: 'فلاح', phone: '+966500000013' },
  { label: 'حالب', phone: '+966500000014' },
  { label: 'مستثمر', phone: '+966500000015' },
];
const DEMO_PASSWORD = 'Admin#1234';

export default function Login() {
  const router = useRouter();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const login = useLogin();
  const submit = async () => {
    try {
      const result = await login.mutateAsync({ phone, password });
      if (result.user.status === 'PENDING') router.replace('/pending-approval');
      else if (result.user.status === 'FROZEN') router.replace('/frozen');
      else if (result.user.status === 'REJECTED') router.replace('/rejected');
      else router.replace('/home');
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'ACCOUNT_PENDING') router.replace('/pending-approval');
      if (code === 'ACCOUNT_FROZEN') router.replace('/frozen');
    }
  };
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <View style={styles.orbit} />
          <View style={styles.orbitInner} />
          <BrandLockup inverse />
          <Text style={styles.tagline}>حلقة وصل، وتجارة أوثق</Text>
        </View>
        <Card style={styles.card}>
          <Text style={styles.title}>مرحباً بعودتك</Text><Text style={styles.subtitle}>سجّل الدخول لإدارة عملياتك الميدانية.</Text>
          <Input label="رقم الهاتف" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="+9665xxxxxxxxx" autoCapitalize="none" />
          <Input label="كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••" />
          {login.error ? <Text style={styles.error}>{mapErrorCode((login.error as { code?: string }).code)}</Text> : null}
          <Button title="دخول" onPress={submit} loading={login.isPending} />
          <View style={styles.demoBox}>
            <Text style={styles.demoTitle}>حسابات تجريبية على الخادم الحقيقي</Text>
            <Text style={styles.demoHint}>اختر دوراً للتعبئة التلقائية. كلمة المرور: {DEMO_PASSWORD}</Text>
            <View style={styles.demoRoles}>{demoAccounts.map((account) => <Pressable key={account.phone} onPress={() => { setPhone(account.phone); setPassword(DEMO_PASSWORD); login.reset(); }} style={styles.demoRole}><Text style={styles.demoRoleText}>{account.label}</Text></Pressable>)}</View>
          </View>
          <Button title="طلب حساب جديد" variant="ghost" onPress={() => router.push('/register-request')} />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 16 },
  hero: { position: 'relative', overflow: 'hidden', minHeight: 138, justifyContent: 'center', alignItems: 'flex-start', gap: 12, padding: 20, borderRadius: 24, backgroundColor: colors.forest, ...shadow },
  orbit: { position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 1, borderColor: colors.goldDark, opacity: 0.35, top: -94, right: -42 },
  orbitInner: { position: 'absolute', width: 134, height: 134, borderRadius: 67, borderWidth: 1, borderColor: colors.goldDark, opacity: 0.25, top: -66, right: -13 },
  tagline: { color: colors.paper, fontSize: 13, fontFamily: 'IBMPlexSansArabic', fontWeight: '600', opacity: 0.9 },
  card: { gap: 16, borderRadius: radius.lg }, title: { color: colors.text, fontSize: 23, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, subtitle: { color: colors.muted, marginTop: -10 },
  error: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'},
  demoBox: { backgroundColor: colors.greenSoft, borderRadius: radius.md, padding: 13, gap: 7 },
  demoTitle: { color: colors.green, fontSize: 14, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  demoHint: { color: colors.muted, fontSize: 11, fontFamily: 'IBMPlexSansArabic', lineHeight: 18 },
  demoRoles: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 3 },
  demoRole: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  demoRoleText: { color: colors.green, fontSize: 12, fontFamily: 'IBMPlexSansArabic', fontWeight: '800' },
});
