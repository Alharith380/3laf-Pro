import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { StatusBadge } from '@/shared/ui/status-badge';
import { MoneyText } from '@/shared/ui/money-text';
import { useGuarantees } from '@/features/guarantees/application/use-guarantees';
import { colors } from '@/shared/theme';

export default function GuaranteeList() {
  const router = useRouter();
  const query = useGuarantees();
  return <Screen><PageHeader title="الكفالات" subtitle="سقف الكفالة والرصيد المتبقي" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching} isEmpty={!query.data?.length} emptyTitle="لا توجد كفالات"><View style={styles.body}>{query.data?.map((guarantee) => <Pressable key={guarantee.id} onPress={() => router.push({ pathname: '/guarantee-sign', params: { id: guarantee.id } })}><Card style={styles.card}><View style={styles.row}><View style={styles.copy}><Text style={styles.title}>{guarantee.collectorLabel ?? 'كفالة الحالب'}</Text><Text style={styles.id}>{guarantee.id}</Text></View><StatusBadge status={guarantee.status} /></View><View style={styles.amounts}><View><Text style={styles.label}>السقف</Text><MoneyText cents={guarantee.capCents} style={styles.amount} /></View><View><Text style={styles.label}>المتبقي</Text><MoneyText cents={guarantee.remainingCents} style={styles.amount} /></View></View><Text style={styles.link}>مراجعة الكفالة ←</Text></Card></Pressable>)}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 11 }, card: { gap: 13 }, row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 }, copy: { flex: 1 }, title: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, id: { color: colors.muted, fontSize: 11 , fontFamily: 'IBMPlexSansArabic'}, amounts: { flexDirection: 'row', gap: 30, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 11 }, label: { color: colors.muted, fontSize: 11 , fontFamily: 'IBMPlexSansArabic'}, amount: { fontSize: 18, fontFamily: 'IBMPlexSansArabic', marginTop: 3 }, link: { color: colors.green, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'} });
