import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { useAuthStore } from '@/features/auth/application/auth-store';
import { useLedgerStatement } from '@/features/ledger/application/use-ledger';
import { formatDate, formatMoney } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

export default function StatementScreen() {
  const user = useAuthStore((s) => s.user);
  const query = useLedgerStatement(user?.id);
  const statement = query.data;
  const rows = statement?.lines ?? [];
  return (
    <Screen>
      <PageHeader title="كشف الحساب" subtitle="حركة الحساب وفق قيود الدفتر" />
      <AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching} isEmpty={!rows.length} emptyTitle="لا توجد قيود حالياً">
        <View style={styles.body}>
          {statement ? (
            <Card style={styles.summary}>
              <DataRow label="الرصيد الختامي" value={formatMoney(statement.closingBalanceCents)} />
              <DataRow label="عدد القيود" value={String(rows.length)} />
            </Card>
          ) : null}
          {rows.map((row) => (
            <Card key={row.id} style={styles.card}>
              <DataRow label="التاريخ" value={formatDate(row.date ?? row.occurredAt)} />
              <DataRow label="المرجع" value={row.reference ?? '—'} />
              <DataRow label="مدين" value={row.debit ?? '—'} />
              <DataRow label="دائن" value={row.credit ?? '—'} />
              <DataRow label="المبلغ" value={formatMoney(row.amountCents ?? 0)} />
              <DataRow label="الرصيد بعد القيد" value={formatMoney(row.runningCents ?? 0)} />
              {row.note ? <Text style={styles.note}>{row.note}</Text> : null}
            </Card>
          ))}
        </View>
      </AsyncBoundary>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 12 },
  summary: { gap: 8, borderColor: colors.goldDark },
  card: { gap: 8 },
  note: { color: colors.muted, fontSize: 12, fontFamily: 'IBMPlexSansArabic', lineHeight: 18 },
});
