import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { BrandLockup } from '@/shared/ui/brand-lockup';
import { useRegister, type RegisterInput } from '@/features/auth/application/use-auth';
import { mapErrorCode } from '@/shared/lib/error-map';
import { colors, radius } from '@/shared/theme';

const roles = [
  { value: 'TRADER', label: 'تاجر' }, { value: 'CRUSHER', label: 'مجرشة' },
  { value: 'FARMER', label: 'فلاح' }, { value: 'MILK_COLLECTOR', label: 'حالب' },
  { value: 'INVESTOR', label: 'مستثمر' },
] as const;

type Form = {
  fullName: string;
  phone: string;
  password: string;
  companyName: string;
  role: RegisterInput['role'];
  nationalId: string;
  iban: string;
  address: string;
  requestedAmountCents: string;
};

const MIN_INVESTMENT_CENTS = 5000;

function validate(form: Form): string {
  if (form.fullName.trim().length < 3) return 'الاسم الكامل قصير جداً';
  if (form.password.length < 8) return 'كلمة المرور يجب ألا تقل عن 8 أحرف';
  if (form.role !== 'INVESTOR') return '';
  if (!form.nationalId.trim()) return 'رقم الهوية أو الإقامة مطلوب';
  if (!form.iban.trim()) return 'رقم الآيبان مطلوب';
  if (!form.address.trim()) return 'العنوان مطلوب';
  if (!/^\d+$/.test(form.requestedAmountCents) || Number(form.requestedAmountCents) < MIN_INVESTMENT_CENTS) {
    return 'أقل مبلغ للاستثمار 50$ (5000 سنت)';
  }
  return '';
}

export default function RegisterRequest() {
  const router = useRouter();
  const [form, setForm] = useState<Form>({
    fullName: '', phone: '', password: '', companyName: '', role: 'TRADER',
    nationalId: '', iban: '', address: '', requestedAmountCents: '',
  });
  const [validation, setValidation] = useState('');
  const register = useRegister();
  const isInvestor = form.role === 'INVESTOR';
  const update = (patch: Partial<Form>) => setForm((current) => ({ ...current, ...patch }));

  const submit = async () => {
    const message = validate(form);
    setValidation(message);
    if (message) return;
    try {
      await register.mutateAsync({
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        password: form.password,
        role: form.role,
        ...(isInvestor
          ? {
              nationalId: form.nationalId.trim(),
              iban: form.iban.trim(),
              address: form.address.trim(),
              requestedAmountCents: Number(form.requestedAmountCents),
            }
          : { companyName: form.companyName.trim() || undefined }),
      });
      router.replace('/pending-approval');
    } catch { /* shown below */ }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.brand}><BrandLockup /></View>
        <Card style={styles.card}>
          <Text style={styles.title}>طلب حساب جديد</Text>
          <Text style={styles.subtitle}>{isInvestor ? 'طلب المستثمر بانتظار مراجعة مدير المكتب وتأكيد استلام المبلغ.' : 'لن يُفعّل الحساب قبل موافقة مدير المكتب.'}</Text>
          <Text style={styles.label}>نوع النشاط</Text>
          <View style={styles.roles}>{roles.map((role) => <Pressable key={role.value} onPress={() => update({ role: role.value })} style={[styles.role, form.role === role.value && styles.roleActive]}><Text style={[styles.roleText, form.role === role.value && styles.roleTextActive]}>{role.label}</Text></Pressable>)}</View>
          <Input label="الاسم الكامل" value={form.fullName} onChangeText={(fullName) => update({ fullName })} />
          <Input label="رقم الهاتف" value={form.phone} onChangeText={(phone) => update({ phone })} keyboardType="phone-pad" />
          {isInvestor ? (
            <>
              <Input label="رقم الهوية / الإقامة" value={form.nationalId} onChangeText={(nationalId) => update({ nationalId })} />
              <Input label="رقم الآيبان" value={form.iban} onChangeText={(iban) => update({ iban })} />
              <Input label="العنوان" value={form.address} onChangeText={(address) => update({ address })} />
              <Input label="مبلغ الاستثمار (بالسنتات)" value={form.requestedAmountCents} onChangeText={(requestedAmountCents) => update({ requestedAmountCents })} keyboardType="numeric" hint="الحد الأدنى 5000 سنت = 50$" />
            </>
          ) : (
            <Input label="اسم الشركة أو الجهة" value={form.companyName} onChangeText={(companyName) => update({ companyName })} />
          )}
          <Input label="كلمة المرور" value={form.password} onChangeText={(password) => update({ password })} secureTextEntry />
          {validation ? <Text style={styles.error}>{validation}</Text> : null}
          {register.error ? <Text style={styles.error}>{mapErrorCode((register.error as { code?: string }).code)}</Text> : null}
          <Button title="إرسال الطلب" onPress={submit} loading={register.isPending} />
          <Button title="لدي حساب" variant="ghost" onPress={() => router.back()} />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory }, scroll: { flexGrow: 1, justifyContent: 'center', padding: 18 }, brand: { alignSelf: 'center', marginBottom: 18 }, card: { gap: 15 }, title: { color: colors.text, fontSize: 24, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, subtitle: { color: colors.muted, marginTop: -9 },
  label: { color: colors.text, fontWeight: '700', fontFamily: 'IBMPlexSansArabic', fontSize: 13 }, roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, role: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sand, paddingHorizontal: 14, paddingVertical: 9 }, roleActive: { backgroundColor: colors.green, borderColor: colors.goldDark }, roleText: { color: colors.muted, fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'}, roleTextActive: { color: colors.paper }, error: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'},
});
