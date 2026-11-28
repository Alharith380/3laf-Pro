import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { MoneyText } from '@/shared/ui/money-text';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useInvestorDeals } from '@/features/investor/application/use-investor';
import { formatDate } from '@/shared/lib/format';
import { colors, radius } from '@/shared/theme';

export default function InvestorDeals() {
  const query = useInvestorDeals();
  const deals = query.data ?? [];

  return (
    <Screen>
      <PageHeader title="صفقات أموالي" subtitle="كل صفقة دخل فيها رأس مالك، ونصيبك من أرباحها." />
      <AsyncBoundary
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        refreshing={query.isRefetching}
        isEmpty={!query.isLoading && !query.error && deals.length === 0}
        emptyTitle="لا توجد صفقات شارك رأس مالك فيها بعد"
      >
        <View style={styles.list}>
          {deals.map((share) => (
            <Card key={share.id} style={styles.card}>
              <View style={styles.head}>
                <Text style={styles.dealId}>صفقة #{share.dealId.slice(0, 8)}</Text>
                <StatusBadge status={share.status} />
              </View>
              <View style={styles.details}>
                <View style={styles.detail}><Text style={styles.label}>الشهر</Text><Text style={[styles.value, styles.ltr]}>{share.monthKey}</Text></View>
                <View style={styles.detail}><Text style={styles.label}>حصتي</Text><Text style={styles.value}>{(share.shareBps / 100).toFixed(2)}%</Text></View>
                <View style={styles.detail}><Text style={styles.label}>رأس المال</Text><MoneyText cents={share.capitalCents} style={styles.value} /></View>
                <View style={styles.detail}><Text style={styles.label}>إجمالي الصندوق</Text><MoneyText cents={share.totalPoolCents} style={styles.value} /></View>
                <View style={styles.detail}><Text style={styles.label}>أرباحي</Text><MoneyText cents={share.profitCents} style={styles.value} /></View>
                <View style={styles.detail}><Text style={styles.label}>حالة الصفقة</Text><StatusBadge status={share.dealStatus} /></View>
                {share.plateNumber ? <View style={styles.detail}><Text style={styles.label}>اللوحة</Text><Text style={[styles.value, styles.ltr]}>{share.plateNumber}</Text></View> : null}
              </View>
              <Text style={styles.date}>{formatDate(share.createdAt)}</Text>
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
  dealId: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  details: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  detail: { width: '47%', backgroundColor: colors.sand, borderRadius: radius.sm, padding: 10, gap: 4 },
  label: { color: colors.muted, fontSize: 11 , fontFamily: 'IBMPlexSansArabic'},
  value: { color: colors.text, fontSize: 13, fontFamily: 'IBMPlexSansArabic', fontWeight: '800' },
  ltr: { writingDirection: 'ltr' },
  date: { color: colors.muted, fontSize: 11, fontFamily: 'IBMPlexSansArabic', textAlign: 'right' },
});
