import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button';
import { DataRow } from '@/shared/ui/data-row';
import { useBookDeal, useMarketShipment } from '@/features/deals/application/use-deals';
import { useCreateCheckout } from '@/features/payments/application/use-payments';
import { createIdempotencyKey } from '@/shared/lib/idempotency';
import { bookDealSchema } from '@/features/deals/domain/schema';
import { deleteDraft, readDraft, saveDraft } from '@/shared/storage/drafts';
import { formatMoney, formatWeight } from '@/shared/lib/format';
import { mapErrorCode } from '@/shared/lib/error-map';
import { colors, radius } from '@/shared/theme';

export default function BookShipment() {
  const { shipmentId } = useLocalSearchParams<{ shipmentId: string }>();
  const router = useRouter();
  const shipment = useMarketShipment(shipmentId);
  const book = useBookDeal();
  const checkout = useCreateCheckout();
  const [terms, setTerms] = useState<'CASH' | 'CREDIT' | 'CARD'>('CASH');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());
  const [draftReady, setDraftReady] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    readDraft(`book-${shipmentId}`, bookDealSchema).then((draft) => {
      if (draft) { setTerms(draft.paymentTerms); setIdempotencyKey(draft.idempotencyKey); }
      setDraftReady(true);
    });
  }, [shipmentId]);
  useEffect(() => {
    if (!draftReady || terms === 'CARD') return;
    saveDraft(`book-${shipmentId}`, { shipmentId, paymentTerms: terms, idempotencyKey }, bookDealSchema).catch(() => undefined);
  }, [shipmentId, terms, idempotencyKey, draftReady]);
  const submit = async () => {
    setMessage('');
    if (terms === 'CARD') {
      try {
        const session = await checkout.mutateAsync({ shipmentId, idempotencyKey });
        await deleteDraft(`book-${shipmentId}`);
        if (session.url) await Linking.openURL(session.url);
        router.replace({ pathname: '/checkout-status', params: { id: session.id } });
      } catch (e) {
        setMessage(mapErrorCode((e as { code?: string }).code));
      }
      return;
    }
    const parsed = bookDealSchema.safeParse({ shipmentId, paymentTerms: terms, idempotencyKey });
    if (!parsed.success) { setMessage('بيانات الحجز غير مكتملة'); return; }
    try {
      const result = await book.mutateAsync(parsed.data);
      await deleteDraft(`book-${shipmentId}`);
      router.replace({ pathname: '/deal-detail', params: { id: result.dealId } });
    } catch { /* shown below */ }
  };
  const err = message || (book.error ? mapErrorCode((book.error as { code?: string }).code) : '') || (checkout.error ? mapErrorCode((checkout.error as { code?: string }).code) : '');
  return <Screen><PageHeader title="حجز شحنة" subtitle="راجع الكمية والسعر قبل تأكيد الحجز" /><AsyncBoundary loading={shipment.isLoading} error={shipment.error} onRetry={() => shipment.refetch()}><View style={styles.body}>{shipment.data ? <Card style={styles.card}><Text style={styles.title}>{shipment.data.material?.name} · {shipment.data.material?.grade ?? '—'}</Text><DataRow label="الكمية" value={formatWeight(shipment.data.expectedWeightKg)} /><DataRow label="السعر المعتمد" value={`${formatMoney(shipment.data.priceCents)} / طن`} /><DataRow label="منطقة التسليم" value={shipment.data.deliveryZone ?? '—'} /><DataRow label="المورّد" value={shipment.data.traderLabel ?? 'مورّد معتمد'} /><View style={styles.notice}><Text style={styles.noticeTitle}>السعر يُثبَّت داخل الصفقة</Text><Text style={styles.noticeText}>السعر مثبت داخل الصفقة عند نجاح الحجز، ولا يغيّره تحديث سعر السوق لاحقاً.</Text></View></Card> : null}<Text style={styles.label}>طريقة الدفع</Text><View style={styles.terms}><Pressable onPress={() => setTerms('CASH')} style={[styles.term, terms === 'CASH' && styles.termActive]}><Text style={[styles.termText, terms === 'CASH' && styles.termTextActive]}>نقداً</Text></Pressable><Pressable onPress={() => setTerms('CREDIT')} style={[styles.term, terms === 'CREDIT' && styles.termActive]}><Text style={[styles.termText, terms === 'CREDIT' && styles.termTextActive]}>بالأجل</Text></Pressable><Pressable onPress={() => setTerms('CARD')} style={[styles.term, terms === 'CARD' && styles.termActive]}><Text style={[styles.termText, terms === 'CARD' && styles.termTextActive]}>بطاقة</Text></Pressable></View>{err ? <Text style={styles.error}>{err}</Text> : null}<Button title={terms === 'CARD' ? 'متابعة الدفع بالبطاقة' : 'تأكيد الحجز'} onPress={submit} loading={book.isPending || checkout.isPending} /><Text style={styles.caption}>{terms === 'CARD' ? 'سيتم فتح Stripe Checkout ثم متابعة حالة الجلسة داخل التطبيق.' : 'أول حجز صالح يفوز بالشحنة. طلب الحجز ذرّي بالكامل.'}</Text></View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 14 }, card: { gap: 10 }, title: { color: colors.text, fontSize: 20, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, notice: { backgroundColor: colors.greenSoft, borderRadius: 12, padding: 13, gap: 4 }, noticeTitle: { color: colors.green, fontWeight: '900' , fontFamily: 'IBMPlexSansArabic'}, noticeText: { color: colors.text, lineHeight: 20 }, label: { color: colors.text, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'}, terms: { flexDirection: 'row', gap: 8 }, term: { flex: 1, alignItems: 'center', padding: 13, borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, backgroundColor: colors.sand }, termActive: { backgroundColor: colors.green, borderColor: colors.goldDark }, termText: { color: colors.muted, fontWeight: '800' , fontFamily: 'IBMPlexSansArabic'}, termTextActive: { color: colors.paper }, error: { color: colors.red, textAlign: 'center', fontWeight: '700' , fontFamily: 'IBMPlexSansArabic'}, caption: { color: colors.muted, textAlign: 'center', lineHeight: 20 } });
