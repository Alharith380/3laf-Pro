import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { WeightInput } from '@/shared/ui/weight-input';
import { Button } from '@/shared/ui/button';
import { StatusBadge } from '@/shared/ui/status-badge';
import { useMaterials } from '@/features/common/application/use-materials';
import { useConsignments, useCreateConsignment } from '@/features/farmer/application/use-farmer';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { formatWeight } from '@/shared/lib/format';
import { mapErrorCode } from '@/shared/lib/error-map';
import { consignmentSchema } from '@/features/farmer/domain/schema';
import { readDraft, saveDraft } from '@/shared/storage/drafts';
import { colors, radius } from '@/shared/theme';

export default function ConsignmentDrop() {
  const router = useRouter();
  const materials = useMaterials();
  const consignments = useConsignments();
  const create = useCreateConsignment();
  const [materialId, setMaterialId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [weight, setWeight] = useState('');
  const [dropPointId, setDropPointId] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());
  const [draftReady, setDraftReady] = useState(false);
  const [message, setMessage] = useState('');
  const material = materials.data?.find((item) => item.id === materialId);
  useEffect(() => { readDraft('farmer-consignment', consignmentSchema).then((draft) => { if (draft) { setMaterialId(draft.materialId); setGradeId(draft.gradeId); setWeight(String(draft.weightKg)); setDropPointId(draft.dropPointId); setIdempotencyKey(draft.idempotencyKey); } setDraftReady(true); }); }, []);
  useEffect(() => { if (draftReady) saveDraft('farmer-consignment', { materialId, gradeId, weightKg: Number(weight) || 0, dropPointId, idempotencyKey }, consignmentSchema).catch(() => undefined); }, [materialId, gradeId, weight, dropPointId, idempotencyKey, draftReady]);
  const submit = async () => { const parsed = consignmentSchema.safeParse({ materialId, gradeId, weightKg: weight, dropPointId, idempotencyKey }); if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? 'راجع البيانات المطلوبة'); return; } try { await create.mutateAsync(parsed.data); setWeight(''); setIdempotencyKey(createIdempotencyKey()); } catch { /* below */ } };
  return <Screen><PageHeader title="التسليم بالأمانة" subtitle="تسليم المحصول دون سلفة، ومتابعة حالته" /><AsyncBoundary loading={materials.isLoading} error={materials.error} onRetry={() => materials.refetch()}><View style={styles.body}><Card style={styles.card}><Text style={styles.section}>بيانات المحصول</Text><View style={styles.chips}>{materials.data?.map((item) => <Pressable key={item.id} onPress={() => { setMaterialId(item.id); setGradeId(''); }} style={[styles.chip, materialId === item.id && styles.chipActive]}><Text style={[styles.chipText, materialId === item.id && styles.chipTextActive]}>{item.name}</Text></Pressable>)}</View><View style={styles.chips}>{material?.grades?.map((grade) => <Pressable key={grade.id} onPress={() => setGradeId(grade.id)} style={[styles.chip, gradeId === grade.id && styles.chipActive]}><Text style={[styles.chipText, gradeId === grade.id && styles.chipTextActive]}>{grade.name}</Text></Pressable>)}</View><WeightInput label="الوزن (كغ)" value={weight} onChangeText={setWeight} /><Input label="معرف نقطة الاستلام" value={dropPointId} onChangeText={setDropPointId} placeholder="Point ID" hint="يظهر رمز نقطة الاستلام المعتمد في حسابك." />{message || create.error ? <Text style={styles.error}>{message || mapErrorCode((create.error as { code?: string }).code)}</Text> : null}<Button title="تسليم المحصول بالأمانة" onPress={submit} loading={create.isPending} disabled={!materialId || !gradeId || Number(weight) <= 0 || !dropPointId} /></Card><Card style={styles.card}><Text style={styles.section}>عمليات الأمانة</Text>{consignments.data?.length ? consignments.data.map((item) => <Pressable key={item.id} style={styles.row} onPress={() => router.push({ pathname: '/consignment-detail', params: { id: item.id } } as never)}><View><Text style={styles.rowTitle}>{item.material?.name ?? 'محصول'} · {formatWeight(item.weightKg)}</Text><Text style={styles.meta}>{item.id}</Text></View><StatusBadge status={item.status} /></Pressable>) : <Text style={styles.meta}>لا توجد عمليات أمانة.</Text>}</Card></View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, card: { gap: 13 }, section: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sand, borderRadius: radius.pill, paddingHorizontal: 13, paddingVertical: 8 }, chipActive: { backgroundColor: colors.green, borderColor: colors.goldDark }, chipText: { color: colors.muted, fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'}, chipTextActive: { color: colors.paper }, error: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'}, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.sand }, rowTitle: { color: colors.text, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'}, meta: { color: colors.muted, fontSize: 11 , fontFamily: 'IBMPlexSansArabic'} });
