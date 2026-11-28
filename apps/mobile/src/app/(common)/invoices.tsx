import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { StatusBadge } from '@/shared/ui/status-badge';
import { Button } from '@/shared/ui/button';
import { useInvoices, useInvoice } from '@/features/payments/application/use-payments';
import { formatDate, formatMoney } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

export default function InvoicesScreen() {
  const query = useInvoices();
  const [selectedId, setSelectedId] = useState<string | undefined>();
  const detail = useInvoice(selectedId);
  const rows = query.data ?? [];
  return (
    <Screen>
      <PageHeader title="الفواتير" subtitle="فواتير الشراء والدفع بالبطاقة" />
      <AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching} isEmpty={!rows.length} emptyTitle="لا توجد فواتير">
        <View style={styles.body}>
          {rows.map((inv) => (
            <Pressable key={inv.id} onPress={() => setSelectedId(inv.id)}>
              <Card style={styles.card}>
                <View style={styles.row}><Text style={styles.title}>{inv.number ?? inv.id}</Text><StatusBadge status={inv.status} /></View>
                <DataRow label="المبلغ" value={formatMoney(inv.amountCents)} />
                <DataRow label="التاريخ" value={formatDate(inv.paidAt ?? inv.issuedAt)} />
              </Card>
            </Pressable>
          ))}
          {selectedId ? (
            <Card style={styles.detail}>
              <Text style={styles.section}>تفاصيل الفاتورة</Text>
              {detail.isLoading ? <Text style={styles.muted}>جارٍ التحميل...</Text> : null}
              {detail.data ? <>
                <DataRow label="رقم الفاتورة" value={detail.data.number ?? detail.data.id} />
                <DataRow label="الحالة" value={detail.data.status} />
                <DataRow label="المبلغ" value={formatMoney(detail.data.amountCents)} />
                <DataRow label="صفقة" value={detail.data.dealId} />
                <DataRow label="دفعة" value={detail.data.paymentId ?? '—'} />
                <DataRow label="تاريخ الإصدار" value={formatDate(detail.data.issuedAt)} />
                <DataRow label="تاريخ الدفع" value={formatDate(detail.data.paidAt)} />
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
  title: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  detail: { gap: 10, borderColor: colors.goldDark },
  section: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  muted: { color: colors.muted },
});
