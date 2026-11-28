import React from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { StatusBadge } from '@/shared/ui/status-badge';
import { Button } from '@/shared/ui/button';
import { useCheckoutSession } from '@/features/payments/application/use-payments';
import { formatDate, formatMoney } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

export default function CheckoutStatusScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useCheckoutSession(id);
  const s = query.data;
  return (
    <Screen>
      <PageHeader title="حالة الدفع بالبطاقة" subtitle="متابعة جلسة Stripe Checkout" />
      <AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching}>
        <View style={styles.body}>
          {s ? (
            <Card style={styles.card}>
              <View style={styles.row}><Text style={styles.title}>جلسة الدفع</Text><StatusBadge status={s.status} /></View>
              <DataRow label="المعرف" value={s.id} />
              <DataRow label="الشحنة" value={s.shipmentId} />
              <DataRow label="المبلغ" value={formatMoney(s.amountCents)} />
              <DataRow label="الصفقة" value={s.dealId ?? '—'} />
              <DataRow label="الفاتورة" value={s.invoiceId ?? '—'} />
              <DataRow label="الدفعة" value={s.paymentId ?? '—'} />
              <DataRow label="تنتهي" value={formatDate(s.expiresAt)} />
              {s.failureReason ? <Text style={styles.error}>{s.failureReason}</Text> : null}
              {s.status === 'PENDING' && s.url ? <Button title="فتح صفحة الدفع" onPress={() => Linking.openURL(s.url!)} /> : null}
              {s.status === 'PENDING' ? <Text style={styles.note}>يتم تحديث الحالة تلقائيًا كل 4 ثوانٍ.</Text> : null}
            </Card>
          ) : null}
        </View>
      </AsyncBoundary>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  card: { gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { color: colors.text, fontSize: 18, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  error: { color: colors.red, fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'},
  note: { color: colors.muted, textAlign: 'center' },
});
