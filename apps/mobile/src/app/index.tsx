import React from 'react';
import { Redirect } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuthStore } from '@/features/auth/application/auth-store';
import { colors } from '@/shared/theme';

export default function Index() {
  const { ready, token, user } = useAuthStore();
  if (!ready) return <View style={styles.center}><ActivityIndicator size="large" color={colors.green} /></View>;
  if (!token) return <Redirect href="/login" />;
  if (!user) return <View style={styles.center}><ActivityIndicator size="large" color={colors.green} /></View>;
  if (user.status === 'PENDING') return <Redirect href="/pending-approval" />;
  if (user?.status === 'FROZEN') return <Redirect href="/frozen" />;
  if (user?.status === 'REJECTED') return <Redirect href="/rejected" />;
  return <Redirect href="/home" />;
}

const styles = StyleSheet.create({ center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ivory } });
