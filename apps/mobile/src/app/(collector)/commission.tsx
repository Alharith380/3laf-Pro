import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/shared/lib/http-client';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { colors } from '@/shared/theme';

interface CommissionRates { brokerageBps: number; consignmentBps: number; collectorBps: number; validFrom?: string; }

export default function CollectorCommission() {
  const query = useQuery({ queryKey: ['commission-rates'], queryFn: () => apiRequest<CommissionRates>('/commissions/rates') });
  return <Screen><PageHeader title="عمولة الحالب" subtitle="النسبة المعتمدة من النظام؛ لا يحسب التطبيق عمولة محلية" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching}><View style={styles.body}><Card style={styles.hero}><Text style={styles.heroLabel}>نسبة عمولة الحالب المعتمدة</Text><Text style={styles.heroValue}>{query.data ? `${query.data.collectorBps / 100}%` : '—'}</Text><Text style={styles.heroNote}>تُحتسب عند تأكيد المالية وتُعرض القيمة من الخادم.</Text></Card><Card style={styles.card}><Text style={styles.section}>نسب النظام الحالية</Text><DataRow label="وساطة" value={`${(query.data?.brokerageBps ?? 0) / 100}%`} /><DataRow label="أمانة" value={`${(query.data?.consignmentBps ?? 0) / 100}%`} /><DataRow label="حالب" value={`${(query.data?.collectorBps ?? 0) / 100}%`} /></Card></View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, hero: { backgroundColor: colors.forest, borderColor: colors.goldDark, gap: 5 }, heroLabel: { color: '#DDE9E1' }, heroValue: { color: colors.gold, fontSize: 36, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, heroNote: { color: '#DDE9E1', lineHeight: 20 }, card: { gap: 11 }, section: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' } });
