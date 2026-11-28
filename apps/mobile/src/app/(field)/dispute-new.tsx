import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { Card } from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { Button } from '@/shared/ui/button';
import { useOpenDispute } from '@/features/disputes/application/use-disputes';
import { pickImages, uploadPickedImages, type UploadedMedia } from '@/shared/media';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { mapErrorCode } from '@/shared/lib/error-map';
import { disputeSchema } from '@/features/disputes/domain/schema';
import { readDraft, saveDraft } from '@/shared/storage/drafts';
import { colors } from '@/shared/theme';

export default function DisputeNew() {
  const { dealId } = useLocalSearchParams<{ dealId: string }>();
  const router = useRouter();
  const [description, setDescription] = useState('');
  const [media, setMedia] = useState<UploadedMedia[]>([]);
  const open = useOpenDispute();
  const pick = async () => { try { const assets = await pickImages(3 - media.length); if (assets.length) setMedia([...media, ...(await uploadPickedImages(assets))]); } catch { setMessage('تعذّر رفع الدليل'); } };
  const [message, setMessage] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());
  const [draftReady, setDraftReady] = useState(false);
  useEffect(() => { readDraft(`dispute-${dealId}`, disputeSchema).then((draft) => { if (draft) { setDescription(draft.description); setIdempotencyKey(draft.idempotencyKey); } setDraftReady(true); }); }, [dealId]);
  useEffect(() => { if (draftReady) saveDraft(`dispute-${dealId}`, { dealId, description, evidenceIds: media.map((item) => item.id), idempotencyKey }, disputeSchema).catch(() => undefined); }, [dealId, description, media, idempotencyKey, draftReady]);
  const submit = async () => { const parsed = disputeSchema.safeParse({ dealId, description, evidenceIds: media.map((item) => item.id), idempotencyKey }); if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? 'راجع الوصف والأدلة'); return; } try { const result = await open.mutateAsync(parsed.data); router.replace({ pathname: '/dispute-detail', params: { id: result.id } }); } catch (error) { setMessage(mapErrorCode((error as { code?: string }).code)); } };
  return <Screen><PageHeader title="فتح نزاع" subtitle="المهلة المتاحة 24 ساعة، ويطلب الدليل صورة أو وزناً موثقاً" /><View style={styles.body}><Card style={styles.card}><Text style={styles.section}>وصف الفرق</Text><Input label="وصف واضح للمشكلة" value={description} onChangeText={setDescription} multiline placeholder="اذكر سبب الاعتراض ووقت اكتشافه" /><Text style={styles.section}>الأدلة</Text><View style={styles.photos}>{media.map((item) => <Image key={item.id} source={{ uri: item.localUri }} style={styles.photo} />)}{media.length < 3 ? <Pressable onPress={pick} style={styles.add}><Text style={styles.plus}>＋</Text><Text style={styles.addText}>إضافة دليل</Text></Pressable> : null}</View><Text style={styles.note}>تُرفع الصور فوراً، ولا يحتفظ التطبيق بنسخة base64.</Text></Card>{open.error || message ? <Text style={styles.error}>{message || mapErrorCode((open.error as { code?: string })?.code)}</Text> : null}<Button title="إرسال النزاع" onPress={submit} loading={open.isPending} /></View></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, card: { gap: 14 }, section: { color: colors.text, fontSize: 16, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, photos: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' }, photo: { width: 84, height: 84, borderRadius: 12 }, add: { width: 84, height: 84, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.goldDark, alignItems: 'center', justifyContent: 'center' }, plus: { color: colors.green, fontSize: 26 , fontFamily: 'IBMPlexSansArabic'}, addText: { color: colors.muted, fontSize: 10 , fontFamily: 'IBMPlexSansArabic'}, note: { color: colors.muted, lineHeight: 20 }, error: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'} });
