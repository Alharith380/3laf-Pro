import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { StatusBadge } from '@/shared/ui/status-badge';
import { Button } from '@/shared/ui/button';
import { usePayments, usePayment } from '@/features/payments/application/use-payments';
import { formatDate, formatMoney } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

export default function PaymentsScreen() {
  const query = usePayments();
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const detail = usePayment(selectedId);
  const rows = query.data ?? [];
  return (
    <Screen>
      <PageHeader title="المدفوعات" subtitle="سجل دفعاتك وحالاتها" />
      <AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching} isEmpty={!rows.length} emptyTitle="لا توجد مدفوعات">
        <View style={styles.body}>
          {rows.map((p) => (
            <Pressable key={p.id} onPress={() => setSelectedId(p.id)}>
              <Card style={styles.card}>
                <View style={styles.row}><Text style={styles.title}>{p.reference ?? p.id}</Text><StatusBadge status={p.status} /></View>
                <DataRow label="المبلغ" value={formatMoney(p.amountCents)} />
                <DataRow label="الطريقة" value={p.method ?? '—'} />
                <DataRow label="التاريخ" value={formatDate(p.paidAt ?? p.createdAt)} />
              </Card>
            </Pressable>
          ))}
          {selectedId ? (
            <Card style={styles.detail}>
              <Text style={styles.section}>تفاصيل الدفعة</Text>
              {detail.isLoading ? <Text style={styles.muted}>جارٍ التحميل...</Text> : null}
              {detail.data ? <>
                <DataRow label="المعرف" value={detail.data.id} />
                <DataRow label="الحالة" value={detail.data.status} />
                <DataRow label="المبلغ" value={formatMoney(detail.data.amountCents)} />
                <DataRow label="الطريقة" value={detail.data.method ?? '—'} />
                <DataRow label="المرجع" value={detail.data.reference ?? '—'} />
                <DataRow label="رقم الإيصال" value={detail.data.receiptNumber ?? '—'} />
                <DataRow label="ملاحظة" value={detail.data.note ?? '—'} />
              </> : null}
              <Button title="إغلاق" variant="secondary" onPress={() => setSelectedId(undefined)} />
            </Card>
          ) : null}
        </View>
      </AsyncBoundary>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  card: { gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { color: colors.text, fontSize: 15, fontFamily: 'IBMPlexSansArabic', fontWeight: '900', flex: 1 },
  detail: { gap: 10, borderColor: colors.goldDark },
  section: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  muted: { color: colors.muted },
});
