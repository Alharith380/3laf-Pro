import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { DataRow } from '@/shared/ui/data-row';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useCancelShipment, useRelistRequest, useShipment, useUpdateShipment, useVerifyShipment, useWithdrawShipment } from '@/features/shipment/application/use-shipments';
import { VERIFICATION_STATUS } from '@/shared/config/constants';
import { formatDate, formatMoney, formatWeight } from '@/shared/lib/format';
import { mapErrorCode } from '@/shared/lib/error-map';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { colors } from '@/shared/theme';

const EDITABLE = new Set(['PENDING_REVIEW', 'APPROVED', 'LISTED', 'DRAFT']);
const CANCELLABLE = new Set(['PENDING_REVIEW', 'APPROVED', 'LISTED', 'DRAFT', 'EXPIRED']);

export default function ShipmentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useShipment(id);
  const verify = useVerifyShipment();
  const relist = useRelistRequest();
  const withdraw = useWithdrawShipment();
  const update = useUpdateShipment();
  const cancel = useCancelShipment();
  const [verifyKey, setVerifyKey] = useState(() => createIdempotencyKey());
  const [relistKey, setRelistKey] = useState(() => createIdempotencyKey());
  const [withdrawKey, setWithdrawKey] = useState(() => createIdempotencyKey());
  const [edit, setEdit] = useState({ expectedWeightKg: '', deliveryZone: '', deliveryAddress: '' });
  const [editReady, setEditReady] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [msg, setMsg] = useState('');
  const shipment = query.data;
  if (shipment && !editReady) {
    setEdit({ expectedWeightKg: String(shipment.expectedWeightKg ?? ''), deliveryZone: shipment.deliveryZone ?? '', deliveryAddress: shipment.deliveryAddress ?? '' });
    setEditReady(true);
  }
  const actionError = verify.error ?? relist.error ?? withdraw.error ?? update.error ?? cancel.error;
  const onUpdate = async () => {
    setMsg('');
    try {
      await update.mutateAsync({ id, expectedWeightKg: Number(edit.expectedWeightKg), deliveryZone: edit.deliveryZone, deliveryAddress: edit.deliveryAddress });
      setMsg('تم حفظ التعديل.');
    } catch (e) { setMsg(mapErrorCode((e as { code?: string }).code)); }
  };
  const onCancel = async () => {
    setMsg('');
    if (!cancelReason.trim()) { setMsg('سبب الإلغاء مطلوب'); return; }
    try {
      await cancel.mutateAsync({ id, reason: cancelReason.trim() });
      setCancelReason('');
      setMsg('تم إلغاء الشحنة.');
    } catch (e) { setMsg(mapErrorCode((e as { code?: string }).code)); }
  };
  return <Screen><PageHeader title="تفاصيل الشحنة" subtitle="الحالة، التحقق، والتعديل قبل الاعتماد" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} refreshing={query.isRefetching}><View style={styles.body}>{shipment ? <>
    <Card style={styles.card}><View style={styles.row}><View><Text style={styles.title}>{shipment.material?.name} · {shipment.material?.grade ?? '—'}</Text><Text style={styles.id}>{shipment.id}</Text></View><StatusBadge status={shipment.status} /></View><DataRow label="الوزن المتوقع" value={formatWeight(shipment.expectedWeightKg)} /><DataRow label="السعر المعتمد" value={shipment.priceCents !== undefined ? `${formatMoney(shipment.priceCents)} / طن` : '—'} /><DataRow label="منطقة التسليم" value={shipment.deliveryZone ?? '—'} /><DataRow label="عنوان التسليم" value={shipment.deliveryAddress ?? '—'} /><DataRow label="تاريخ الإنشاء" value={formatDate(shipment.createdAt)} /><DataRow label="نهاية العرض" value={formatDate(shipment.expiresAt)} /></Card>
    <Card style={styles.card}><Text style={styles.section}>تحقق السيارة</Text><View style={styles.row}><Text style={styles.label}>نتيجة الفحص</Text><StatusBadge status={shipment.verification?.status} tone={VERIFICATION_STATUS[shipment.verification?.status ?? 'NOT_CHECKED']?.tone} /></View><DataRow label="رقم اللوحة" value={shipment.vehicle?.plateNumber ?? '—'} /><DataRow label="السائق" value={shipment.vehicle?.driverName ?? '—'} /><DataRow label="وقت الفحص" value={formatDate(shipment.verification?.checkedAt)} />{['UNAVAILABLE', 'PENDING'].includes(shipment.verification?.status ?? '') ? <Button title="إعادة طلب التحقق" onPress={() => verify.mutate({ id, idempotencyKey: verifyKey })} loading={verify.isPending} /> : null}</Card>
    {EDITABLE.has(shipment.status) ? <Card style={styles.card}><Text style={styles.section}>تعديل قبل الاعتماد</Text><Input label="الوزن المتوقع (كغ)" value={edit.expectedWeightKg} onChangeText={(v) => setEdit((s) => ({ ...s, expectedWeightKg: v }))} keyboardType="numeric" /><Input label="منطقة التسليم" value={edit.deliveryZone} onChangeText={(v) => setEdit((s) => ({ ...s, deliveryZone: v }))} /><Input label="عنوان التسليم" value={edit.deliveryAddress} onChangeText={(v) => setEdit((s) => ({ ...s, deliveryAddress: v }))} /><Button title="حفظ التعديل" onPress={onUpdate} loading={update.isPending} /></Card> : null}
    {CANCELLABLE.has(shipment.status) ? <Card style={styles.card}><Text style={styles.section}>إلغاء الشحنة</Text><Input label="سبب الإلغاء" value={cancelReason} onChangeText={setCancelReason} /><Button title="إلغاء الشحنة" variant="danger" onPress={onCancel} loading={cancel.isPending} /></Card> : null}
    {msg || actionError ? <Text style={styles.error}>{msg || mapErrorCode((actionError as { code?: string }).code)}</Text> : null}
    {shipment.status === 'EXPIRED' ? <Card style={styles.actions}><Text style={styles.section}>إجراءات ما بعد الانتهاء</Text><Text style={styles.note}>يمكنك طلب إعادة العرض أو سحب الشحنة. إعادة العرض تخضع لمراجعة المكتب.</Text><Button title="طلب إعادة العرض" onPress={() => relist.mutate({ id, idempotencyKey: relistKey })} loading={relist.isPending} /><Button title="سحب الشحنة" variant="danger" onPress={() => withdraw.mutate({ id, idempotencyKey: withdrawKey })} loading={withdraw.isPending} /></Card> : null}
    {shipment.status === 'LISTED' ? <Button title="سحب الشحنة من السوق" variant="danger" onPress={() => withdraw.mutate({ id, idempotencyKey: withdrawKey })} loading={withdraw.isPending} /> : null}
  </> : null}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, card: { gap: 11 }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }, title: { color: colors.text, fontSize: 19, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, id: { color: colors.muted, fontSize: 11, fontFamily: 'IBMPlexSansArabic', marginTop: 3 }, section: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, label: { color: colors.text, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'}, actions: { gap: 11 }, note: { color: colors.muted, lineHeight: 21 }, error: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'} });