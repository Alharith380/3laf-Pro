import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import { useMarket } from '@/features/deals/application/use-deals';
import { formatMoney, formatWeight } from '@/shared/lib/format';
import { colors, radius } from '@/shared/theme';

export default function MarketList() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const query = useMarket();
  const shipments = query.data?.filter((item) => `${item.material?.name} ${item.traderLabel ?? ''} ${item.deliveryZone ?? ''}`.toLowerCase().includes(search.toLowerCase())) ?? [];
  return <Screen><PageHeader title="سوق الشحنات" subtitle="الشحنات المعروضة فقط؛ اسم البائع غير ظاهر" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching}><View style={styles.body}><Input placeholder="ابحث بالمادة أو المنطقة" value={search} onChangeText={setSearch} />{shipments.length ? shipments.map((shipment) => <Pressable key={shipment.id} onPress={() => router.push({ pathname: '/book-shipment', params: { shipmentId: shipment.id } })}><Card style={styles.card}><View style={styles.row}><View style={styles.copy}><Text style={styles.title}>{shipment.material?.name} · {shipment.material?.grade ?? '—'}</Text><Text style={styles.label}>{shipment.traderLabel ?? 'مورّد معتمد'}</Text></View><Text style={styles.price}>{formatMoney(shipment.priceCents)}<Text style={styles.perTon}> / طن</Text></Text></View><View style={styles.metaRow}><Text style={styles.meta}>{formatWeight(shipment.expectedWeightKg)}</Text><Text style={styles.meta}>{shipment.deliveryZone ?? 'المنطقة —'}</Text></View><Button title="عرض وحجز" variant="secondary" onPress={() => router.push({ pathname: '/book-shipment', params: { shipmentId: shipment.id } })} /></Card></Pressable>) : <Text style={styles.empty}>لا توجد شحنات تطابق البحث.</Text>}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 12 }, card: { gap: 12 }, row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 }, copy: { flex: 1, gap: 4 }, title: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, label: { color: colors.muted }, price: { color: colors.green, fontSize: 20, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, perTon: { fontSize: 11, fontFamily: 'IBMPlexSansArabic', fontWeight: '600' }, metaRow: { flexDirection: 'row', gap: 18, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 }, meta: { color: colors.muted, fontSize: 12 , fontFamily: 'IBMPlexSansArabic'}, empty: { color: colors.muted, textAlign: 'center', padding: 30 } });
