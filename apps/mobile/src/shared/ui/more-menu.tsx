import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Card } from '@/shared/ui/card';
import { PageHeader, Screen } from '@/shared/ui/screen';
import { colors, spacing } from '@/shared/theme';

const destinations: { title: string; description: string; href: Href }[] = [
  { title: 'الرئيسية', description: 'العودة إلى لوحة البداية', href: '/(common)/home' },
  { title: 'الإشعارات', description: 'متابعة آخر التحديثات والتنبيهات', href: '/(common)/notifications' },
  { title: 'حسابي', description: 'عرض بيانات الحساب وإعداداته', href: '/(common)/profile' },
  { title: 'كشف الحساب', description: 'مراجعة الحركات والأرصدة', href: '/(common)/statement' },
  { title: 'الفواتير', description: 'عرض الفواتير المسجلة', href: '/(common)/invoices' },
  { title: 'المدفوعات', description: 'متابعة عمليات الدفع', href: '/(common)/payments' },
];

export function MoreMenu() {
  const router = useRouter();

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <PageHeader title="المزيد" subtitle="روابط سريعة إلى حسابك وخدماتك." />
        <View style={styles.list}>
          {destinations.map((destination) => (
            <Card key={destination.title} style={styles.card}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${destination.title}. ${destination.description}`}
                onPress={() => router.push(destination.href)}
                style={({ pressed }) => [styles.item, pressed && styles.pressed]}
              >
                <View style={styles.copy}>
                  <Text style={styles.title}>{destination.title}</Text>
                  <Text style={styles.description}>{destination.description}</Text>
                </View>
                <Text style={styles.arrow}>‹</Text>
              </Pressable>
            </Card>
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 104 },
  list: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  card: { padding: 0, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  copy: { flex: 1, gap: 4 },
  title: { color: colors.text, fontSize: 15, fontFamily: 'IBMPlexSansArabic', fontWeight: '800' },
  description: { color: colors.muted, fontSize: 12, fontFamily: 'IBMPlexSansArabic', lineHeight: 18 },
  arrow: { color: colors.goldDark, fontSize: 26, lineHeight: 30, fontWeight: '700' },
});
