import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import { DataRow } from '@/shared/ui/data-row';
import { MoneyText } from '@/shared/ui/money-text';
import { useGuarantee, useSignGuarantee } from '@/features/guarantees/application/use-guarantees';
import { useRecheckPassword } from '@/features/auth/application/use-auth';
import { mapErrorCode } from '@/shared/lib/error-map';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { colors } from '@/shared/theme';

export default function GuaranteeSign() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useGuarantee(id);
  const recheck = useRecheckPassword();
  const sign = useSignGuarantee();
  const [password, setPassword] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());
  const submit = async () => {
    try {
      await recheck.mutateAsync(password);
      await sign.mutateAsync({ id, password, idempotencyKey });
      setPassword('');
      setIdempotencyKey(createIdempotencyKey());
    } catch { /* shown below */ }
  };
  return <Screen><PageHeader title="توقيع الكفالة" subtitle="يلزم التحقق من كلمة المرور قبل التفعيل" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()}><View style={styles.body}>{query.data ? <Card style={styles.card}><Text style={styles.section}>بيانات الكفالة</Text><DataRow label="الحالة" value={query.data.status} /><DataRow label="السقف" value={<MoneyText cents={query.data.capCents} />} /><DataRow label="المتبقي" value={<MoneyText cents={query.data.remainingCents} />} /></Card> : null}<Card style={styles.card}><Input label="أعد إدخال كلمة المرور" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••" /><Text style={styles.note}>تستخدم كلمة المرور في الذاكرة للتحقق والتوقيع، ثم تُفرَّغ ولا تُحفظ في المسودة.</Text>{recheck.error || sign.error ? <Text style={styles.error}>{mapErrorCode(((recheck.error ?? sign.error) as { code?: string }).code)}</Text> : null}<Button title="تحقق وتوقيع الكفالة" onPress={submit} loading={recheck.isPending || sign.isPending} disabled={!password} /></Card></View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, card: { gap: 12 }, section: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, note: { color: colors.muted, lineHeight: 20 }, error: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'} });
