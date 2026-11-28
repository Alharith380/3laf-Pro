import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import { useFarmers } from '@/features/farmer/application/use-farmer';
import { useCollectDebt, useGuarantees } from '@/features/guarantees/application/use-guarantees';
import { pickImages, uploadPickedImages, type UploadedMedia } from '@/shared/media';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mapErrorCode } from '@/shared/lib/error-map';
import { debtCollectionSchema } from '@/features/guarantees/domain/schema';
import { readDraft, saveDraft } from '@/shared/storage/drafts';
import { colors, radius } from '@/shared/theme';

export default function CollectDebt() {
  const farmers = useFarmers();
  const guarantees = useGuarantees();
  const collect = useCollectDebt();
  const [guaranteeId, setGuaranteeId] = useState('');
  const [farmerId, setFarmerId] = useState('');
  const [amount, setAmount] = useState('');
  const [proof, setProof] = useState<UploadedMedia | null>(null);
  const pick = async () => { try { const assets = await pickImages(1); if (assets.length) setProof((await uploadPickedImages(assets))[0]); } catch { setMessage('تعذّر رفع إثبات التحويل'); } };
  const [message, setMessage] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());
  const [draftReady, setDraftReady] = useState(false);
  useEffect(() => { readDraft('collector-debt', debtCollectionSchema).then((draft) => { if (draft) { setGuaranteeId(draft.guaranteeId); setFarmerId(draft.farmerId); setAmount(String(draft.amountCents / 100)); setProof({ id: draft.proofId, url: '', localUri: '' }); setIdempotencyKey(draft.idempotencyKey); } setDraftReady(true); }); }, []);
  useEffect(() => { if (draftReady) saveDraft('collector-debt', { guaranteeId, farmerId, amountCents: Math.round(Number(amount) * 100) || 0, proofId: proof?.id ?? '', idempotencyKey }, debtCollectionSchema).catch(() => undefined); }, [guaranteeId, farmerId, amount, proof, idempotencyKey, draftReady]);
  const submit = async () => { const parsed = debtCollectionSchema.safeParse({ guaranteeId, farmerId, amountCents: Math.round(Number(amount) * 100), proofId: proof?.id ?? '', idempotencyKey }); if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? 'راجع بيانات التحصيل'); return; } try { const result = await collect.mutateAsync(parsed.data); setMessage(result.message ?? `تم تحصيل ${result.collectedCents ?? 0} سنت`); setAmount(''); setProof(null); setIdempotencyKey(createIdempotencyKey()); } catch (error) { setMessage(mapErrorCode((error as { code?: string }).code)); } };
  return <Screen><PageHeader title="تحصيل دين" subtitle="سجّل مبلغ التحويل وإرفاق إثبات واضح" /><AsyncBoundary loading={farmers.isLoading || guarantees.isLoading} error={farmers.error ?? guarantees.error} onRetry={() => { farmers.refetch(); guarantees.refetch(); }}><View style={styles.body}><Card style={styles.card}><Text style={styles.section}>الكفالة</Text><View style={styles.chips}>{guarantees.data?.map((item) => <Pressable key={item.id} onPress={() => setGuaranteeId(item.id)} style={[styles.chip, guaranteeId === item.id && styles.chipActive]}><Text style={[styles.chipText, guaranteeId === item.id && styles.chipTextActive]}>{item.id}</Text></Pressable>)}</View><Text style={styles.section}>الفلاح</Text><View style={styles.chips}>{farmers.data?.map((item) => <Pressable key={item.id} onPress={() => setFarmerId(item.id)} style={[styles.chip, farmerId === item.id && styles.chipActive]}><Text style={[styles.chipText, farmerId === item.id && styles.chipTextActive]}>{item.fullName}</Text></Pressable>)}</View><Input label="المبلغ المحصل بالدولار" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" /><Text style={styles.section}>إثبات التحويل</Text>{proof ? (proof.localUri ? <Image source={{ uri: proof.localUri }} style={styles.proof} /> : <Text style={styles.meta}>تم اختيار إثبات محفوظ في المسودة.</Text>) : <Button title="رفع إثبات التحويل" variant="secondary" onPress={pick} />}{message ? <Text style={styles.error}>{message}</Text> : null}{collect.error ? <Text style={styles.error}>{mapErrorCode((collect.error as { code?: string }).code)}</Text> : null}<Button title="تسجيل التحصيل" onPress={submit} loading={collect.isPending} disabled={!guaranteeId || !farmerId || Number(amount) <= 0 || !proof} /></Card></View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, card: { gap: 14 }, section: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 }, chip: { borderWidth: 1, borderColor: colors.line, backgroundColor: colors.sand, borderRadius: radius.pill, paddingHorizontal: 13, paddingVertical: 8 }, chipActive: { backgroundColor: colors.green, borderColor: colors.goldDark }, chipText: { color: colors.muted, fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'}, chipTextActive: { color: colors.paper }, proof: { width: '100%', height: 220, borderRadius: 12 }, meta: { color: colors.muted }, error: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'} });
