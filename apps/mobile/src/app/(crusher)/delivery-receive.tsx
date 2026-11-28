import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { WeightInput } from '@/shared/ui/weight-input';
import { Button } from '@/shared/ui/button';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useConfirmDelivery, useDeliveries, useReceiveDelivery, useWeightPreview } from '@/features/delivery/application/use-delivery';
import { formatDate, formatWeight } from '@/shared/lib/format';
import { mapErrorCode } from '@/shared/lib/error-map';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { colors, radius } from '@/shared/theme';

export default function DeliveryReceive() {
  const router = useRouter();
  const deliveries = useDeliveries();
  const [dealId, setDealId] = useState('');
  const [weight, setWeight] = useState('');
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());
  const [confirmKey, setConfirmKey] = useState(() => createIdempotencyKey());
  const selectedDelivery = deliveries.data?.find((item) => item.dealId === dealId);
  const preview = useWeightPreview(dealId, Number(weight));
  const receive = useReceiveDelivery();
  const confirm = useConfirmDelivery();
  const received = receive.data;
  const submitReceive = async () => {
    try { await receive.mutateAsync({ dealId, receivedWeightKg: Number(weight), notes, idempotencyKey }); setIdempotencyKey(createIdempotencyKey()); } catch (error) { if ((error as { code?: string }).code === 'WEIGHT_MISMATCH') router.push({ pathname: '/dispute-new', params: { dealId } }); }
  };
  return <Screen><PageHeader title="استلام الشحنة" subtitle="المراجعة إلزامية قبل تسجيل وزن الاستلام" /><AsyncBoundary loading={deliveries.isLoading} error={deliveries.error} onRetry={() => deliveries.refetch()} refreshing={deliveries.isRefetching}><View style={styles.body}><Card style={styles.card}><Text style={styles.section}>1. اختر عملية التسليم</Text>{deliveries.data?.length ? deliveries.data.map((item) => <Pressable key={item.dealId} onPress={() => setDealId(item.dealId)} style={[styles.deal, dealId === item.dealId && styles.dealActive]}><View style={styles.dealCopy}><Text style={styles.dealId}>{item.dealId}</Text><Text style={styles.dealMeta}>{formatWeight(item.loadedWeightKg)} محمّل</Text></View><StatusBadge status={item.status} /></Pressable>) : <Text style={styles.empty}>لا توجد عمليات تسليم بانتظار الاستلام.</Text>}</Card>{dealId ? <Card style={styles.card}><Text style={styles.section}>2. وزن الاستلام</Text>{selectedDelivery?.autoConfirmAt ? <Text style={styles.muted}>موعد التأكيد التلقائي: {formatDate(selectedDelivery.autoConfirmAt)}</Text> : null}{selectedDelivery?.status === 'IN_DISPUTE' ? <Text style={styles.error}>الصفقة في نزاع؛ لا يمكن تسجيل وزن جديد أو التأكيد.</Text> : null}<WeightInput label="الوزن المستلم (كغ)" value={weight} onChangeText={setWeight} /><Input label="ملاحظة (اختياري)" value={notes} onChangeText={setNotes} multiline />{preview.isLoading ? <Text style={styles.muted}>جارٍ مقارنة الوزن…</Text> : preview.data ? <View style={[styles.review, preview.data.wouldOpenDispute && styles.reviewBad]}><Text style={styles.reviewTitle}>{preview.data.wouldOpenDispute ? 'سيُفتح نزاع تلقائياً' : 'الوزن ضمن التفاوت المسموح'}</Text><Text style={styles.reviewText}>الوزن المحجوز: {formatWeight(preview.data.expectedWeightKg)}</Text><Text style={styles.reviewText}>الوزن المحمّل: {formatWeight(preview.data.loadedWeightKg)}</Text><Text style={styles.reviewText}>الفرق: {formatWeight(Math.abs(preview.data.differenceKg))}</Text><Text style={styles.reviewText}>حد التفاوت: {formatWeight(preview.data.toleranceKg)}</Text><Text style={styles.reviewText}>الوزن المحاسبي: {formatWeight(preview.data.accountingWeightKg)}</Text></View> : <Text style={styles.muted}>أدخل وزناً صحيحاً لعرض مقارنة الوزن.</Text>}{receive.error ? <Text style={styles.error}>{mapErrorCode((receive.error as { code?: string }).code)}</Text> : null}<Button title="إرسال وزن الاستلام" onPress={submitReceive} disabled={!preview.data || selectedDelivery?.status === 'IN_DISPUTE'} loading={receive.isPending} /></Card> : null}{received ? <Card style={styles.card}><Text style={styles.section}>3. تأكيد الاستلام</Text><Text style={styles.bodyText}>تم تسجيل الاستلام. التأكيد يقيّد المحاسبة، ولذلك لا يُعاد تلقائياً عند انقطاع الشبكة.</Text>{confirm.error ? <Text style={styles.error}>{mapErrorCode((confirm.error as { code?: string }).code)}</Text> : null}{received.status === 'IN_DISPUTE' ? <Button title="عرض النزاع" variant="danger" onPress={() => router.push({ pathname: '/dispute-new', params: { dealId } })} /> : <Button title="تأكيد الاستلام" onPress={() => confirm.mutate({ dealId, idempotencyKey: confirmKey }, { onSuccess: () => setConfirmKey(createIdempotencyKey()) })} loading={confirm.isPending} />}</Card> : null}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, card: { gap: 12 }, section: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, deal: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sand, borderRadius: radius.md, padding: 13, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, dealActive: { borderColor: colors.goldDark, backgroundColor: colors.greenSoft }, dealCopy: { gap: 3 }, dealId: { color: colors.text, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'}, dealMeta: { color: colors.muted, fontSize: 12 , fontFamily: 'IBMPlexSansArabic'}, empty: { color: colors.muted, textAlign: 'center', padding: 16 }, muted: { color: colors.muted }, review: { backgroundColor: colors.greenSoft, borderRadius: 12, padding: 13, gap: 4 }, reviewBad: { backgroundColor: colors.redSoft }, reviewTitle: { color: colors.green, fontWeight: '900' , fontFamily: 'IBMPlexSansArabic'}, reviewText: { color: colors.text }, bodyText: { color: colors.muted, lineHeight: 21 }, error: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'} });
