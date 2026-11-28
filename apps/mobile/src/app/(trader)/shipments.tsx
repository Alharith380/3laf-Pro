import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useShipments } from '@/features/shipment/application/use-shipments';
import { formatDate, formatWeight } from '@/shared/lib/format';
import { colors, radius } from '@/shared/theme';

export default function ShipmentList() {
  const router = useRouter();
  const query = useShipments();
  return <Screen><PageHeader title="شحناتي" subtitle="سجل الشحنات والتحقق وعرضها في السوق" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching} isEmpty={!query.data?.length} emptyTitle="لم تسجل أي شحنة بعد"><View style={styles.body}><Button title="＋ تسجيل شحنة جديدة" onPress={() => router.push('/shipment-form')} />{query.data?.map((shipment) => <Pressable key={shipment.id} onPress={() => router.push({ pathname: '/shipment-detail', params: { id: shipment.id } })}><Card style={styles.card}><View style={styles.row}><View style={styles.copy}><Text style={styles.title}>{shipment.material?.name ?? 'شحنة'} · {shipment.material?.grade ?? '—'}</Text><Text style={styles.meta}>{formatWeight(shipment.expectedWeightKg)} · {shipment.deliveryZone ?? 'المنطقة —'}</Text></View><StatusBadge status={shipment.status} /></View><View style={styles.footer}><Text style={styles.date}>{formatDate(shipment.createdAt)}</Text><Text style={styles.link}>عرض التفاصيل ←</Text></View></Card></Pressable>)}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 11 }, card: { gap: 14 }, row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 }, copy: { flex: 1, gap: 5 }, title: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, meta: { color: colors.muted }, footer: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 11, flexDirection: 'row', justifyContent: 'space-between' }, date: { color: colors.muted, fontSize: 11 , fontFamily: 'IBMPlexSansArabic'}, link: { color: colors.green, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'} });
