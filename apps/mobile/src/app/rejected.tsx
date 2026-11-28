import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { useMe, useResubmit } from '@/features/auth/application/use-auth';
import { useAuthStore } from '@/features/auth/application/auth-store';
import { mapErrorCode } from '@/shared/lib/error-map';
import { colors } from '@/shared/theme';

export default function Rejected() {
  const router = useRouter();
  const me = useMe();
  const user = useAuthStore((state) => state.user);
  const resubmit = useResubmit();
  const [form, setForm] = useState({ fullName: '', phone: '', companyName: '' });
  useEffect(() => { if (me.data) setForm({ fullName: me.data.fullName ?? '', phone: me.data.phone ?? '', companyName: me.data.companyName ?? '' }); }, [me.data]);
  const submit = async () => { try { await resubmit.mutateAsync(form); router.replace('/pending-approval'); } catch { /* below */ } };
  return (
    <View style={styles.screen}>
      <Card style={styles.card}>
        <Text style={styles.title}>بيانات الطلب تحتاج تصحيحاً</Text>
        <View style={styles.reason}><Text style={styles.reasonLabel}>سبب الرفض</Text><Text style={styles.reasonText}>{me.data?.rejectionReason ?? user?.rejectionReason ?? 'راجع بيانات الهوية المرسلة وأعد إرسال الطلب.'}</Text></View>
        <Input label="الاسم الكامل" value={form.fullName} onChangeText={(fullName) => setForm({ ...form, fullName })} />
        <Input label="رقم الهاتف" value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} keyboardType="phone-pad" />
        <Input label="اسم الشركة أو الجهة" value={form.companyName} onChangeText={(companyName) => setForm({ ...form, companyName })} />
        {resubmit.error ? <Text style={styles.error}>{mapErrorCode((resubmit.error as { code?: string }).code)}</Text> : null}
        <Button title="إعادة إرسال الطلب" onPress={submit} loading={resubmit.isPending} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1, backgroundColor: colors.ivory, justifyContent: 'center', padding: 18 }, card: { gap: 15 }, title: { color: colors.text, fontSize: 23, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, reason: { backgroundColor: colors.redSoft, padding: 14, borderRadius: 12, gap: 4 }, reasonLabel: { color: colors.red, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'}, reasonText: { color: colors.text, lineHeight: 21 }, error: { color: colors.red, textAlign: 'center' } });
