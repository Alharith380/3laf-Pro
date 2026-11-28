import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { MoneyText } from '@/shared/ui/money-text';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useInvestorProfits } from '@/features/investor/application/use-investor';
import { formatDate } from '@/shared/lib/format';
import { colors, radius } from '@/shared/theme';

export default function InvestorProfits() {
  const query = useInvestorProfits();
  const profits = query.data ?? [];

  return (
    <Screen>
      <PageHeader title="أرباحي الشهرية" subtitle="تُحتسب الأرباح بعد اعتماد الصفقات، وتُصرف بعد اعتماد المالية." />
      <AsyncBoundary
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        refreshing={query.isRefetching}
        isEmpty={!query.isLoading && !query.error && profits.length === 0}
        emptyTitle="لا توجد أرباح مستحقة بعد"
      >
        <View style={styles.list}>
          {profits.map((payout) => (
            <Card key={payout.id} style={styles.card}>
              <View style={styles.head}>
                <Text style={[styles.month, styles.ltr]}>{payout.monthKey}</Text>
                <StatusBadge status={payout.status} />
              </View>
              <View style={styles.amount}><Text style={styles.label}>المبلغ المستحق</Text><MoneyText cents={payout.amountCents} style={styles.value} /></View>
              <View style={styles.foot}>
                <Text style={styles.meta}>حالة الدفعة: {payout.runStatus === 'APPROVED' ? 'معتمدة' : 'مسودة'}</Text>
                <Text style={styles.meta}>تاريخ الصرف: {formatDate(payout.paidAt)}</Text>
              </View>
            </Card>
          ))}
        </View>
      </AsyncBoundary>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  card: { gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  month: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  ltr: { writingDirection: 'ltr' },
  amount: { backgroundColor: colors.greenSoft, borderRadius: radius.sm, padding: 14, gap: 4 },
  label: { color: colors.muted, fontSize: 12 , fontFamily: 'IBMPlexSansArabic'},
  value: { color: colors.green, fontSize: 26, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  foot: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  meta: { color: colors.muted, fontSize: 11 , fontFamily: 'IBMPlexSansArabic'},
});
