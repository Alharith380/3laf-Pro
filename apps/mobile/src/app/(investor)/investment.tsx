import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { MoneyText } from '@/shared/ui/money-text';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useInvestorProfile } from '@/features/investor/application/use-investor';
import { formatDate } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

export default function Investment() {
  const query = useInvestorProfile();
  const profile = query.data;
  const sharePercent = profile && profile.totalPoolCents > 0
    ? `${((profile.capitalAmountCents / profile.totalPoolCents) * 100).toFixed(2)}%`
    : '—';

  return (
    <Screen>
      <PageHeader title="استثماري" subtitle="رأس مالك، حصتك من الصندوق، وأرباحك." />
      <AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching}>
        {profile ? (
          <View style={styles.body}>
            <Card style={styles.hero}>
              <Text style={styles.heroLabel}>رأس المال المُقيّد</Text>
              <MoneyText cents={profile.capitalAmountCents} style={styles.heroAmount} />
              <View style={styles.heroMeta}>
                <StatusBadge status={profile.capitalStatus} />
                <Text style={styles.heroNote}>حصتي من الصندوق: {sharePercent}</Text>
              </View>
              {profile.rejectionReason ? <Text style={styles.reason}>{profile.rejectionReason}</Text> : null}
            </Card>

            <View style={styles.stats}>
              <Card style={styles.stat}><Text style={styles.statValue}>{profile.investedDealsCount}</Text><Text style={styles.statLabel}>صفقات شاركت فيها</Text></Card>
              <Card style={styles.stat}><MoneyText cents={profile.paidProfitCents} style={styles.statValue} /><Text style={styles.statLabel}>أرباح مدفوعة</Text></Card>
              <Card style={styles.stat}><MoneyText cents={profile.pendingProfitCents} style={styles.statValue} /><Text style={styles.statLabel}>أرباح مستحقة</Text></Card>
            </View>

            <Card style={styles.section}>
              <Text style={styles.sectionTitle}>ملفي الاستثماري</Text>
              <DataRow label="الاسم" value={profile.fullName} />
              <DataRow label="الهاتف" value={profile.phone ?? '—'} />
              <DataRow label="رقم الهوية" value={profile.nationalId} />
              <DataRow label="الآيبان" value={profile.iban} />
              <DataRow label="العنوان" value={profile.address} />
              <DataRow label="المبلغ المطلوب" value={<MoneyText cents={profile.requestedAmountCents} />} />
              <DataRow label="إجمالي الصندوق" value={<MoneyText cents={profile.totalPoolCents} />} />
              <DataRow label="تاريخ الاستلام" value={formatDate(profile.receivedAt)} />
              <DataRow label="تاريخ التقييد" value={formatDate(profile.postedAt)} />
            </Card>
          </View>
        ) : null}
      </AsyncBoundary>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 16 },
  hero: { backgroundColor: colors.forest, borderColor: colors.goldDark, gap: 8 },
  heroLabel: { color: '#DDE9E1', fontSize: 13 , fontFamily: 'IBMPlexSansArabic'},
  heroAmount: { color: colors.gold, fontSize: 34, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  heroMeta: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  heroNote: { color: colors.white, fontWeight: '700', fontFamily: 'IBMPlexSansArabic', fontSize: 13 },
  reason: { color: '#F4C7C2', fontSize: 13 , fontFamily: 'IBMPlexSansArabic'},
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', gap: 5, paddingVertical: 14 },
  statValue: { color: colors.green, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  statLabel: { color: colors.muted, fontSize: 11, fontFamily: 'IBMPlexSansArabic', textAlign: 'center' },
  section: { gap: 2 },
  sectionTitle: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900', marginBottom: 8 },
});
