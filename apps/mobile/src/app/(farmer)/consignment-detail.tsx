import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useConsignment } from '@/features/farmer/application/use-consignment';
import { formatDate, formatMoney, formatWeight } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

export default function ConsignmentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useConsignment(id);
  const c = query.data as any;
  return (
    <Screen>
      <PageHeader title="تفاصيل الأمانة" subtitle="حالة الأمانة والوزن والسعر" />
      <AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching}>
        <View style={styles.body}>
          {c ? (
            <Card style={styles.card}>
              <View style={styles.row}><Text style={styles.title}>{c.material?.name ?? 'محصول'} · {c.material?.grade ?? c.grade ?? '—'}</Text><StatusBadge status={c.status} /></View>
              <DataRow label="المعرف" value={c.id} />
              <DataRow label="الوزن" value={formatWeight(c.weightKg)} />
              <DataRow label="السعر" value={c.priceCents != null ? formatMoney(c.priceCents) : '—'} />
              <DataRow label="نقطة الاستلام" value={c.dropPointId ?? c.dropPoint?.id ?? '—'} />
              <DataRow label="تاريخ الإنشاء" value={formatDate(c.createdAt)} />
              <DataRow label="تاريخ التحديث" value={formatDate(c.updatedAt)} />
              {c.note ? <Text style={styles.note}>{String(c.note)}</Text> : null}
            </Card>
          ) : null}
        </View>
      </AsyncBoundary>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 14 },
  card: { gap: 10 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { color: colors.text, fontSize: 18, fontFamily: 'IBMPlexSansArabic', fontWeight: '900', flex: 1 },
  note: { color: colors.muted, lineHeight: 20 },
});
