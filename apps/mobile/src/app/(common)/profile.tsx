import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import { DataRow } from '@/shared/ui/data-row';
import { useChangePassword, useMe, useUpdateMe } from '@/features/auth/application/use-auth';
import { useAuthStore } from '@/features/auth/application/auth-store';
import { ROLE_LABELS } from '@/shared/config/constants';
import { mapErrorCode } from '@/shared/lib/error-map';
import { colors } from '@/shared/theme';

export default function Profile() {
  const me = useMe();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const update = useUpdateMe();
  const changePassword = useChangePassword();
  const [form, setForm] = useState({ fullName: '', phone: '', companyName: '' });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' });
  useEffect(() => { if (me.data) setForm({ fullName: me.data.fullName ?? '', phone: me.data.phone ?? '', companyName: me.data.companyName ?? '' }); }, [me.data]);
  return <Screen><PageHeader title="حسابي" subtitle="بيانات التواصل وإعدادات الجلسة" /><AsyncBoundary loading={me.isLoading} error={me.error} onRetry={() => me.refetch()}><View style={styles.body}><Card style={styles.card}><Text style={styles.section}>بيانات الحساب</Text><DataRow label="الدور" value={ROLE_LABELS[me.data?.role ?? user?.role ?? ''] ?? '—'} /><DataRow label="الحالة" value={me.data?.status ?? user?.status ?? '—'} /><Input label="الاسم الكامل" value={form.fullName} onChangeText={(fullName) => setForm({ ...form, fullName })} /><Input label="رقم الهاتف" value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} keyboardType="phone-pad" /><Input label="الشركة أو الجهة" value={form.companyName} onChangeText={(companyName) => setForm({ ...form, companyName })} />{update.error ? <Text style={styles.error}>{mapErrorCode((update.error as { code?: string }).code)}</Text> : null}<Button title="حفظ البيانات" onPress={() => update.mutate(form)} loading={update.isPending} /></Card><Card style={styles.card}><Text style={styles.section}>كلمة المرور</Text><Input label="كلمة المرور الحالية" value={passwords.currentPassword} onChangeText={(currentPassword) => setPasswords({ ...passwords, currentPassword })} secureTextEntry /><Input label="كلمة المرور الجديدة" value={passwords.newPassword} onChangeText={(newPassword) => setPasswords({ ...passwords, newPassword })} secureTextEntry />{changePassword.error ? <Text style={styles.error}>{mapErrorCode((changePassword.error as { code?: string }).code)}</Text> : null}<Button title="تغيير كلمة المرور" variant="secondary" onPress={() => changePassword.mutate(passwords)} loading={changePassword.isPending} /></Card><Button title="تسجيل الخروج" variant="danger" onPress={() => logout()} /></View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, card: { gap: 13 }, section: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900', marginBottom: 2 }, error: { color: colors.red, textAlign: 'center' } });
