import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { MoneyText } from '@/shared/ui/money-text';
import { Button } from '@/shared/ui/button';
import { useFarmerAccount, useFarmers } from '@/features/farmer/application/use-farmer';
import { colors, radius } from '@/shared/theme';

export default function Farmers() {
  const query = useFarmers();
  const [selectedId, setSelectedId] = useState('');
  const account = useFarmerAccount(selectedId);
  return <Screen><PageHeader title="الفلاحون" subtitle="مراجعة الحسابات والديون ضمن نطاق الكفالة" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching} isEmpty={!query.data?.length} emptyTitle="لا يوجد فلاحون"><View style={styles.body}>{query.data?.map((farmer) => <Pressable key={farmer.id} onPress={() => setSelectedId(farmer.id)}><Card style={[styles.card, selectedId === farmer.id && styles.selected]}><View style={styles.row}><View><Text style={styles.name}>{farmer.fullName}</Text><Text style={styles.meta}>{farmer.phone ?? '—'}</Text></View><Text style={styles.chevron}>⌄</Text></View></Card></Pressable>)}{selectedId ? <Card style={styles.card}>{account.isLoading ? <Text style={styles.meta}>جارٍ تحميل الحساب…</Text> : account.data ? <><View style={styles.row}><Text style={styles.section}>حساب الفلاح</Text><MoneyText cents={account.data.balanceCents} negative={account.data.balanceNegative} /></View><DataRow label="الدين" value={<MoneyText cents={account.data.debtCents} />} /><DataRow label="الرصيد" value={<MoneyText cents={account.data.balanceCents} negative={account.data.balanceNegative} />} /><DataRow label="سقف الكفالة" value={<MoneyText cents={account.data.guaranteeCapCents} />} /><DataRow label="المتبقي" value={<MoneyText cents={account.data.guaranteeRemainingCents} />} /><DataRow label="الأمانة" value={String(account.data.consignmentCount)} /></> : <Text style={styles.meta}>تعذّر تحميل تفاصيل الحساب.</Text>}</Card> : null}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 10 }, card: { gap: 11 }, selected: { borderColor: colors.goldDark }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, name: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, meta: { color: colors.muted, fontSize: 12, fontFamily: 'IBMPlexSansArabic', marginTop: 3 }, section: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, chevron: { color: colors.goldDark, fontSize: 20 , fontFamily: 'IBMPlexSansArabic'} });
