import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { Card } from '@/shared/ui/card';
import { BrandLockup } from '@/shared/ui/brand-lockup';
import { useAuthStore } from '@/features/auth/application/auth-store';
import { useNotifications } from '@/features/notifications/application/use-notifications';
import { ROLE_LABELS } from '@/shared/config/constants';
import { colors, radius } from '@/shared/theme';

type Action = { title: string; subtitle: string; href: string; mark: string };
const actions: Record<string, Action[]> = {
  TRADER: [
    { title: 'سجل شحناتي', subtitle: 'سجّل شحنة وتابع التحقق والعرض', href: '/shipments', mark: '01' },
    { title: 'السوق', subtitle: 'تصفح الشحنات المتاحة للحجز', href: '/market', mark: '02' },
    { title: 'صفقاتي', subtitle: 'متابعة الحجوزات والأسعار المثبتة', href: '/deals', mark: '03' },
    { title: 'كشف الحساب', subtitle: 'قيود وحركة حسابك', href: '/statement', mark: '04' },
    { title: 'الفواتير', subtitle: 'فواتير الشراء والدفع', href: '/invoices', mark: '05' },
  ],
  CRUSHER: [
    { title: 'استلام شحنة', subtitle: 'قارن الوزن قبل تسجيل الاستلام', href: '/delivery-receive', mark: '01' },
    { title: 'السوق', subtitle: 'ابحث عن الشحنات المتاحة', href: '/market', mark: '02' },
    { title: 'صفقاتي', subtitle: 'تابع حالات الصفقات', href: '/deals', mark: '03' },
  ],
  FARMER: [
    { title: 'حسابي', subtitle: 'الدين والرصيد والكفالة', href: '/account', mark: '01' },
    { title: 'طلب علف', subtitle: 'أنشئ طلب أعلف معتمداً', href: '/feed-request', mark: '02' },
    { title: 'تسليم بالأمانة', subtitle: 'سلّم المحصول وتابع حالته', href: '/consignment-drop', mark: '03' },
    { title: 'كشف الحساب', subtitle: 'قيود وحركة حسابك', href: '/statement', mark: '04' },
    { title: 'الفواتير', subtitle: 'فواتير الشراء والدفع', href: '/invoices', mark: '05' },
    { title: 'المدفوعات', subtitle: 'سجل دفعاتك وحالاتها', href: '/payments', mark: '06' },
  ],
  MILK_COLLECTOR: [
    { title: 'الفلاحون', subtitle: 'مراجعة الحسابات والديون', href: '/farmers', mark: '01' },
    { title: 'الكفالات', subtitle: 'السقف المتبقي وتوقيع العقد', href: '/guarantee-list', mark: '02' },
    { title: 'تحصيل دين', subtitle: 'سجّل التحويل وإثباته', href: '/collect-debt', mark: '03' },
    { title: 'العمولة', subtitle: 'نسبة العمولة المعتمدة', href: '/commission', mark: '04' },
    { title: 'كشف الحساب', subtitle: 'قيود وحركة حسابك', href: '/statement', mark: '05' },
    { title: 'المدفوعات', subtitle: 'سجل دفعاتك وحالاتها', href: '/payments', mark: '06' },
  ],
  INVESTOR: [
    { title: 'استثماري', subtitle: 'رأس المال وحصتك من الصندوق', href: '/investment', mark: '01' },
    { title: 'صفقات أموالي', subtitle: 'الصفقات التي شارك رأس مالك بها', href: '/investor-deals', mark: '02' },
    { title: 'أرباحي الشهرية', subtitle: 'المستحقات والمدفوعات المعتمدة', href: '/investor-profits', mark: '03' },
    { title: 'كشف الحساب', subtitle: 'قيود وحركة حسابك', href: '/statement', mark: '04' },
    { title: 'الفواتير', subtitle: 'فواتير الشراء والدفع', href: '/invoices', mark: '05' },
    { title: 'المدفوعات', subtitle: 'سجل دفعاتك وحالاتها', href: '/payments', mark: '06' },
  ],
};

export default function Home() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const notifications = useNotifications(true);
  const unread = notifications.data?.length ?? 0;
  return (
    <Screen>
      <PageHeader title={`أهلاً، ${user?.fullName?.split(' ')[0] ?? ''}`} subtitle={`مساحة ${ROLE_LABELS[user?.role ?? ''] ?? 'المستخدم'} · كل عملياتك من مكان واحد`} />
      <View style={styles.body}>
        <Card style={styles.welcome}><BrandLockup inverse /><View style={styles.welcomeCopy}><Text style={styles.welcomeTitle}>سوق واضح، واتصال موثوق</Text><Text style={styles.welcomeText}>راجع ما يحتاج متابعة، وسجّل عملياتك بالأرقام كما وردت من الحساب.</Text></View></Card>
        <View style={styles.quick}><Pressable style={styles.quickCard} onPress={() => router.push('/notifications')}><Text style={styles.quickNumber}>{unread}</Text><Text style={styles.quickLabel}>إشعارات جديدة</Text></Pressable><Pressable style={styles.quickCard} onPress={() => router.push('/profile')}><Text style={styles.quickNumber}>—</Text><Text style={styles.quickLabel}>حالة الحساب</Text></Pressable></View>
        <Text style={styles.sectionTitle}>مهامك</Text>
        <View style={styles.list}>{(actions[user?.role ?? ''] ?? []).map((action) => <Pressable key={action.href} onPress={() => router.push(action.href as never)} style={({ pressed }) => [styles.action, pressed && styles.pressed]}><View style={styles.actionMark}><Text style={styles.actionMarkText}>{action.mark}</Text></View><View style={styles.actionCopy}><Text style={styles.actionTitle}>{action.title}</Text><Text style={styles.actionSubtitle}>{action.subtitle}</Text></View><Text style={styles.arrow}>←</Text></Pressable>)}</View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: 16, gap: 18 }, welcome: { backgroundColor: colors.forest, borderColor: colors.goldDark, flexDirection: 'row', alignItems: 'center', gap: 16 }, welcomeCopy: { flex: 1, gap: 4 }, welcomeTitle: { color: colors.white, fontSize: 18, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, welcomeText: { color: '#DDE9E1', lineHeight: 20 },
  quick: { flexDirection: 'row', gap: 10 }, quickCard: { flex: 1, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 14 }, quickNumber: { color: colors.green, fontSize: 23, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, quickLabel: { color: colors.muted, fontSize: 12 , fontFamily: 'IBMPlexSansArabic'},
  sectionTitle: { color: colors.text, fontSize: 18, fontFamily: 'IBMPlexSansArabic', fontWeight: '900' }, list: { gap: 10 }, action: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: 15 }, pressed: { opacity: 0.72 }, actionMark: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.greenSoft }, actionMarkText: { color: colors.green, fontWeight: '900', fontFamily: 'IBMPlexSansArabic', fontSize: 12 }, actionCopy: { flex: 1, gap: 3 }, actionTitle: { color: colors.text, fontSize: 15, fontFamily: 'IBMPlexSansArabic', fontWeight: '800' }, actionSubtitle: { color: colors.muted, fontSize: 12 , fontFamily: 'IBMPlexSansArabic'}, arrow: { color: colors.goldDark, fontSize: 20 , fontFamily: 'IBMPlexSansArabic'},
});
