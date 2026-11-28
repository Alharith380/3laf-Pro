import { Redirect, Stack } from 'expo-router';
import { useAuthStore } from '@/features/auth/application/auth-store';

export default function AuthLayout() {
  const token = useAuthStore((state) => state.token);
  if (token) return <Redirect href="/home" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
