import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Screen, PageHeader } from '@/shared/ui/screen';
import { AsyncBoundary } from '@/shared/ui/async-boundary';
import { Card } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button';
import { useNotifications, useReadAllNotifications, useReadNotification } from '@/features/notifications/application/use-notifications';
import { formatDate } from '@/shared/lib/format';
import { colors } from '@/shared/theme';

export default function Notifications() {
  const query = useNotifications();
  const read = useReadNotification();
  const readAll = useReadAllNotifications();
  return <Screen><PageHeader title="الإشعارات" subtitle="إشعارات المنصة الداخلية فقط" /><AsyncBoundary loading={query.isLoading} error={query.error} onRetry={() => query.refetch()} isEmpty={!query.data?.length} emptyTitle="لا توجد إشعارات"><View style={styles.body}><Button title="تحديد الكل كمقروء" variant="secondary" onPress={() => readAll.mutate()} />{query.data?.map((item) => <Pressable key={item.id} onPress={() => !item.isRead && read.mutate(item.id)}><Card style={[styles.card, !item.isRead && styles.unread]}><View style={styles.row}><Text style={styles.title}>{item.title}</Text>{!item.isRead ? <View style={styles.dot} /> : null}</View><Text style={styles.message}>{item.message}</Text><Text style={styles.date}>{formatDate(item.createdAt)}</Text></Card></Pressable>)}</View></AsyncBoundary></Screen>;
}

const styles = StyleSheet.create({ body: { padding: 16, gap: 10 }, card: { gap: 7, marginBottom: 10 }, unread: { borderColor: colors.goldDark }, row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, title: { color: colors.text, fontWeight: '800', fontFamily: 'IBMPlexSansArabic', fontSize: 15 }, dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.goldDark }, message: { color: colors.muted, lineHeight: 21 }, date: { color: colors.muted, fontSize: 11 , fontFamily: 'IBMPlexSansArabic'} });
