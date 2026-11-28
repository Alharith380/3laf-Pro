import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useDeals } from '@/features/deals/application/use-deals';
import { formatDate, formatMoney, formatWeight } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

export default function DealList() {
  const router = useRouter();
  const query = useDeals();
  return <Screen><PageHeader title="الصفقات" subtitle="الحجوزات والأسعار المثبتة" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching} isEmpty={!query.data?.length} emptyTitle="لا توجد صفقات"><View style={styles.body}>{query.data?.map((deal) => <Pressable key={deal.id} onPress={() => router.push({ pathname: '/deal-detail', params: { id: deal.id } })}><Card style={styles.card}><View style={styles.row}><View style={styles.copy}><Text style={styles.title}>{deal.material?.name ?? 'صفقة شحنة'}</Text><Text style={styles.id}>{deal.id}</Text></View><StatusBadge status={deal.status} /></View><View style={styles.metrics}><View><Text style={styles.metricLabel}>الوزن</Text><Text style={styles.metric}>{formatWeight(deal.lockedWeightKg)}</Text></View><View><Text style={styles.metricLabel}>السعر المثبت</Text><Text style={styles.metric}>{formatMoney(deal.lockedPriceCents)} / طن</Text></View></View><Text style={styles.link}>عرض التفاصيل ←</Text></Card></Pressable>)}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 11 }, card: { gap: 13 }, row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 }, copy: { flex: 1 }, title: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, id: { color: colors.muted, fontSize: 11, fontFamily: 'IBMPlexSansArabic', marginTop: 3 }, metrics: { flexDirection: 'row', gap: 28, borderTopWidth: 1, borderTopColor: colors.line, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 11 }, metricLabel: { color: colors.muted, fontSize: 11 , fontFamily: 'IBMPlexSansArabic'}, metric: { color: colors.text, fontWeight: '800', fontFamily: 'IBMPlexSansArabic', marginTop: 3 }, link: { color: colors.green, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'} });
