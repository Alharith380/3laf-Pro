import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { MoneyText } from '@/shared/ui/money-text';
import { useMyFarmerAccount } from '@/features/farmer/application/use-farmer';
import { colors } from '@/shared/theme';

export default function FarmerAccount() {
  const query = useMyFarmerAccount();
  const account = query.data;
  return <Screen><PageHeader title="حسابي" subtitle="الدين، الرصيد، وسقف الكفالة" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching}><View style={styles.body}>{account ? <><Card style={styles.balanceCard}><Text style={styles.label}>رصيد الفلاح</Text><MoneyText cents={account.balanceCents} negative={account.balanceNegative} style={styles.balance} /><Text style={styles.balanceHint}>{account.balanceNegative ? 'الرصيد مدين ويظهر كاملاً؛ لا يُصفَّر ولا يُخفى.' : 'الرصيد موجب.'}</Text></Card><Card style={styles.card}><Text style={styles.section}>تفاصيل الحساب</Text><DataRow label="الدين" value={<MoneyText cents={account.debtCents} />} /><DataRow label="سقف الكفالة" value={<MoneyText cents={account.guaranteeCapCents} />} /><DataRow label="المتبقي من الكفالة" value={<MoneyText cents={account.guaranteeRemainingCents} />} /><DataRow label="عدد عمليات الأمانة" value={String(account.consignmentCount)} /><DataRow label="الائتمان" value={account.creditAllowed ? 'مسموح' : 'غير مسموح'} /><DataRow label="الحالب" value={account.collectorLabel ?? '—'} /></Card></> : null}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, balanceCard: { backgroundColor: colors.forest, borderColor: colors.goldDark, gap: 5 }, label: { color: '#DDE9E1' }, balance: { color: colors.gold, fontSize: 30 , fontFamily: 'IBMPlexSansArabic'}, balanceHint: { color: '#DDE9E1', lineHeight: 20 }, card: { gap: 11 }, section: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' } });
