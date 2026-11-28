import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors, radius } from '@/shared/theme';

const LABELS: Record<string, string> = {
  REGISTERED: 'مسجلة', APPROVED: 'معتمدة', REJECTED: 'مرفوضة', LISTED: 'معروضة', BOOKED: 'محجوزة',
  LOADING: 'قيد التحميل', IN_TRANSIT: 'في النقل', DELIVERED: 'تم التسليم', CLOSED: 'مغلقة', CANCELLED: 'ملغاة',
  IN_DISPUTE: 'نزاع', EXPIRED: 'منتهية', RELIST_REQUESTED: 'طلب إعادة عرض', PENDING_APPROVAL: 'بانتظار الاعتماد',
  OPEN: 'مفتوح', UNDER_REVIEW: 'قيد المراجعة', RESOLVED: 'محلول', ACTIVE: 'نشط', EXHAUSTED: 'مستنفد',
  PENDING: 'قيد الانتظار', FROZEN: 'مجمّد', COLLECTED: 'محصّل',
  PENDING_RECEIPT: 'بانتظار الاستلام', RECEIVED: 'مُستلم', POSTED: 'مُقيّد بالدفتر',
  DRAFT: 'مسودة', PAID: 'مدفوع',
};

export function StatusBadge({ status, tone }: { status?: string; tone?: 'ok' | 'warn' | 'bad' | 'muted' }) {
  const inferred = status?.includes('REJECT') || status === 'FROZEN' || status === 'EXPIRED' || status === 'CANCELLED'
    ? 'bad' : status?.includes('PENDING') || status?.includes('REQUESTED') || status === 'IN_DISPUTE' ? 'warn'
      : status === 'DRAFT' || !status ? 'muted' : 'ok';
  const selected = tone ?? inferred;
  return <Text style={[styles.badge, styles[selected]]}>{LABELS[status ?? ''] ?? status ?? '—'}</Text>;
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 6, fontSize: 11, fontFamily: 'IBMPlexSansArabic', fontWeight: '800', overflow: 'hidden' },
  ok: { color: colors.green, backgroundColor: colors.greenSoft },
  warn: { color: colors.amber, backgroundColor: colors.amberSoft },
  bad: { color: colors.red, backgroundColor: colors.redSoft },
  muted: { color: colors.muted, backgroundColor: colors.sand },
});
