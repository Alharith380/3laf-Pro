import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { DataRow } from '@/shared/ui/data-row';
import { StatusBadge } from '@/shared/ui/status-badge';
import { MoneyText } from '@/shared/ui/money-text';
import { Button } from '@/shared/ui/button';
import { useAddDisputeEvidence, useDispute } from '@/features/disputes/application/use-disputes';
import { pickImages, uploadPickedImagesPartial, type UploadedMedia } from '@/shared/media';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { formatDate } from '@/shared/lib/format';
import { mapErrorCode } from '@/shared/lib/error-map';
import { colors } from '@/shared/theme';

export default function DisputeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useDispute(id);
  const addEvidence = useAddDisputeEvidence();
  const [media, setMedia] = useState<UploadedMedia[]>([]);
  const [message, setMessage] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());
  const dispute = query.data;

  const pick = async () => {
    const assets = await pickImages(3);
    if (!assets.length) return;
    const result = await uploadPickedImagesPartial(assets);
    setMedia((current) => [...current, ...result.uploaded]);
    setMessage(result.failed ? `فشل رفع ${result.failed} صورة؛ يمكنك إعادة المحاولة.` : 'اكتمل رفع الصور. أرسلها لإضافتها إلى النزاع.');
  };

  const submit = async () => {
    if (!media.length) return;
    try {
      await addEvidence.mutateAsync({ disputeId: id, evidenceIds: media.map((item) => item.id), idempotencyKey });
      setMedia([]);
      setIdempotencyKey(createIdempotencyKey());
      setMessage('أضيفت الأدلة إلى النزاع.');
    } catch (error) {
      setMessage(mapErrorCode((error as { code?: string }).code));
    }
  };

  return (
    <Screen>
      <PageHeader title="تفاصيل النزاع" subtitle="حالة المراجعة والمبلغ المحجوز والأدلة" />
      <AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching}>
        <View style={styles.body}>
          {dispute ? <>
            <Card style={styles.card}>
              <View style={styles.row}><Text style={styles.title}>نزاع {dispute.id}</Text><StatusBadge status={dispute.status} /></View>
              <DataRow label="الصفقة" value={dispute.dealId} />
              <DataRow label="تاريخ الفتح" value={formatDate(dispute.createdAt)} />
              <DataRow label="إغلاق مهلة الأدلة" value={formatDate(dispute.windowClosesAt)} />
              {dispute.windowReopenedAt ? <DataRow label="آخر إعادة فتح" value={formatDate(dispute.windowReopenedAt)} /> : null}
            </Card>
            <Card style={styles.card}>
              <Text style={styles.section}>الوصف والأدلة</Text>
              <Text style={styles.description}>{dispute.description}</Text>
              <Text style={styles.meta}>عدد الأدلة: {dispute.evidenceIds?.length ?? 0}</Text>
              <View style={styles.photos}>{media.map((item) => <Image key={item.id} source={{ uri: item.localUri }} style={styles.photo} />)}</View>
              <Button title="اختيار صور إضافية" variant="secondary" onPress={pick} />
              <Button title="إضافة الأدلة إلى النزاع" onPress={submit} loading={addEvidence.isPending} disabled={!media.length} />
              {message ? <Text style={styles.message}>{message}</Text> : null}
            </Card>
            <Card style={styles.card}>
              <Text style={styles.section}>المبلغ المحجوز</Text>
              <MoneyText cents={dispute.amountHeldCents ?? 0} style={styles.money} />
              <DataRow label="قرار المكتب" value={dispute.decision ?? 'لم يصدر قرار'} />
              <DataRow label="ملاحظة القرار" value={dispute.decisionNote ?? '—'} />
            </Card>
          </> : null}
        </View>
      </AsyncBoundary>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 14 }, card: { gap: 11 }, row: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  title: { color: colors.text, fontSize: 18, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, section: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' },
  description: { color: colors.text, lineHeight: 22 }, meta: { color: colors.muted }, money: { fontSize: 25 , fontFamily: 'IBMPlexSansArabic'},
  photos: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' }, photo: { width: 80, height: 80, borderRadius: 10 },
  message: { color: colors.green, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'},
});
