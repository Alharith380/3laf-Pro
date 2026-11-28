import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useForm } from 'react-hook-form';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { WeightInput } from '@/shared/ui/weight-input';
import { Button } from '@/shared/ui/button';
import { useMaterials } from '@/features/common/application/use-materials';
import { useCreateShipment } from '@/features/shipment/application/use-shipments';
import { shipmentSchema, type ShipmentDraft } from '@/features/shipment/domain/schema';
import { pickImages, uploadPickedImages, type UploadedMedia } from '@/shared/media';
import { readDraft, saveDraft, deleteDraft } from '@/shared/storage/drafts';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mapErrorCode } from '@/shared/lib/error-map';
import { colors, radius } from '@/shared/theme';

const FORM_ID = 'trader-shipment';
export default function ShipmentForm() {
  const router = useRouter();
  const materials = useMaterials();
  const create = useCreateShipment();
  const { register, setValue, watch, reset, getValues } = useForm<ShipmentDraft>({ defaultValues: { materialId: '', gradeId: '', expectedWeightKg: 0, plateNumber: '', driverName: '', driverPhone: '', vehicleNumber: '', photoIds: [], deliveryZone: '', deliveryAddress: '', idempotencyKey: createIdempotencyKey() } });
  const [media, setMedia] = useState<UploadedMedia[]>([]);
  const [message, setMessage] = useState('');
  const [draftReady, setDraftReady] = useState(false);
  const values = watch();
  useEffect(() => { readDraft(FORM_ID, shipmentSchema).then((draft) => { if (draft) { reset(draft); setMessage('تم استرجاع المسودة المحفوظة.'); } setDraftReady(true); }); }, [reset]);
  useEffect(() => { if (draftReady) saveDraft(FORM_ID, getValues(), shipmentSchema).catch(() => undefined); }, [values, draftReady, getValues]);
  const pick = async () => {
    try {
      const assets = await pickImages(3 - media.length);
      if (!assets.length) return;
      const uploaded = await uploadPickedImages(assets);
      const next = [...media, ...uploaded].slice(0, 3);
      setMedia(next); setValue('photoIds', next.map((item) => item.id), { shouldDirty: true });
    } catch { setMessage('تعذّر رفع الصورة. تحقق من الاتصال وصلاحيات الكاميرا.'); }
  };
  const submit = async () => {
    const parsed = shipmentSchema.safeParse(getValues());
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? 'راجع البيانات المطلوبة'); return; }
    try {
      const { idempotencyKey, ...payload } = parsed.data;
      const stableKey = idempotencyKey ?? createIdempotencyKey();
      setValue('idempotencyKey', stableKey, { shouldDirty: true });
      await saveDraft(FORM_ID, { ...payload, idempotencyKey: stableKey }, shipmentSchema);
      const shipment = await create.mutateAsync({ ...payload, idempotencyKey: stableKey });
      await deleteDraft(FORM_ID);
      router.replace({ pathname: '/shipment-detail', params: { id: shipment.id } });
    } catch (error) {
      const code = (error as { code?: string }).code;
      setMessage(code === 'VEHICLE_CHECK_UNAVAILABLE' ? 'تعذّر التحقق من السيارة. حُفظت المسودة، أعد المحاولة لاحقاً.' : mapErrorCode(code));
    }
  };
  const material = materials.data?.find((item) => item.id === values.materialId);
  return <Screen><PageHeader title="تسجيل شحنة" subtitle="أدخل بيانات الشحنة نفسها؛ لا يوجد حساب منفصل للسائق" /><View style={styles.body}><Card style={styles.card}><Text style={styles.section}>المادة والوزن</Text><Text style={styles.label}>المادة</Text><View style={styles.chips}>{materials.data?.map((item) => <Pressable key={item.id} onPress={() => setValue('materialId', item.id, { shouldDirty: true })} style={[styles.chip, values.materialId === item.id && styles.chipActive]}><Text style={[styles.chipText, values.materialId === item.id && styles.chipTextActive]}>{item.name}</Text></Pressable>)}</View><Text style={styles.label}>الدرجة</Text><View style={styles.chips}>{material?.grades?.map((grade) => <Pressable key={grade.id} onPress={() => setValue('gradeId', grade.id, { shouldDirty: true })} style={[styles.chip, values.gradeId === grade.id && styles.chipActive]}><Text style={[styles.chipText, values.gradeId === grade.id && styles.chipTextActive]}>{grade.name}</Text></Pressable>)}</View><WeightInput label="الوزن المتوقع (كغ)" {...register('expectedWeightKg')} /></Card><Card style={styles.card}><Text style={styles.section}>السيارة والسائق</Text><Input label="رقم اللوحة" {...register('plateNumber')} /><Input label="رقم السيارة" {...register('vehicleNumber')} /><Input label="اسم السائق" {...register('driverName')} /><Input label="هاتف السائق" keyboardType="phone-pad" {...register('driverPhone')} /></Card><Card style={styles.card}><Text style={styles.section}>التسليم والصور</Text><Input label="منطقة التسليم" {...register('deliveryZone')} /><Input label="عنوان التسليم" {...register('deliveryAddress')} multiline /><Text style={styles.label}>صور الشحنة ({media.length}/3)</Text><View style={styles.photos}>{media.map((item) => <Image key={item.id} source={{ uri: item.localUri }} style={styles.photo} />)}{media.length < 3 ? <Pressable onPress={pick} style={styles.addPhoto}><Text style={styles.plus}>＋</Text><Text style={styles.addText}>إضافة صورة</Text></Pressable> : null}</View></Card>{message ? <Text style={styles.message}>{message}</Text> : null}<Button title="حفظ وإرسال الشحنة" onPress={submit} loading={create.isPending} /><Button title="حفظ المسودة" variant="secondary" onPress={() => saveDraft(FORM_ID, getValues(), shipmentSchema).then(() => Alert.alert('حُفظت المسودة', 'يمكنك متابعة التعبئة لاحقاً.'))} /></View></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14, paddingBottom: 50 }, card: { gap: 13 }, section: { color: colors.text, fontSize: 17, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, label: { color: colors.text, fontWeight: '700', fontFamily: 'IBMPlexSansArabic', fontSize: 13 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sand, borderRadius: radius.pill, paddingHorizontal: 13, paddingVertical: 8 }, chipActive: { backgroundColor: colors.green, borderColor: colors.goldDark }, chipText: { color: colors.muted, fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'}, chipTextActive: { color: colors.paper }, photos: { flexDirection: 'row', gap: 9, flexWrap: 'wrap' }, photo: { width: 82, height: 82, borderRadius: 12 }, addPhoto: { width: 82, height: 82, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.goldDark, alignItems: 'center', justifyContent: 'center' }, plus: { color: colors.green, fontSize: 25 , fontFamily: 'IBMPlexSansArabic'}, addText: { color: colors.muted, fontSize: 10 , fontFamily: 'IBMPlexSansArabic'}, message: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'} });
