import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button';
import { DataRow } from '@/shared/ui/data-row';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useDeal } from '@/features/deals/application/use-deals';
import { formatDate, formatMoney, formatWeight } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

export default function DealDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const query = useDeal(id);
  const deal = query.data;
  return <Screen><PageHeader title="تفاصيل الصفقة" subtitle="هوية الأطراف مخفية في التطبيق الميداني" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching}><View style={styles.body}>{deal ? <><Card style={styles.card}><View style={styles.row}><Text style={styles.title}>{deal.material?.name ?? 'صفقة شحنة'}</Text><StatusBadge status={deal.status} /></View><DataRow label="رقم الصفقة" value={deal.id} /><DataRow label="الوزن المثبت" value={formatWeight(deal.lockedWeightKg)} /><DataRow label="السعر المثبت" value={`${formatMoney(deal.lockedPriceCents)} / طن`} /><DataRow label="الطرف الآخر" value={deal.traderLabel ?? deal.buyerLabel ?? 'مورّد معتمد'} /><DataRow label="انتهاء الحجز" value={formatDate(deal.expiresAt)} /></Card><Card style={styles.note}><Text style={styles.noteTitle}>سعر الصفقة محفوظ</Text><Text style={styles.noteText}>تحديث السعر المعتمد بعد الحجز لا يغيّر السعر المثبت في هذه الصفقة.</Text></Card><Button title="فتح نزاع عند وجود فرق" variant="danger" onPress={() => router.push({ pathname: '/dispute-new', params: { dealId: id } })} /></> : null}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, card: { gap: 11 }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }, title: { color: colors.text, fontSize: 19, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, note: { backgroundColor: colors.greenSoft, gap: 5 }, noteTitle: { color: colors.green, fontWeight: '900' , fontFamily: 'IBMPlexSansArabic'}, noteText: { color: colors.text, lineHeight: 21 } });
