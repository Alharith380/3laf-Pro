import React from 'react';
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/features/auth/application/auth-store';

export function RoleGate({ allowed, children }: { allowed: string[]; children: React.ReactNode }) {
  const user = useAuthStore((state) => state.user);
  if (!user) return <Redirect href="/login" />;
  if (user.status === 'PENDING') return <Redirect href="/pending-approval" />;
  if (user.status === 'FROZEN') return <Redirect href="/frozen" />;
  if (user.status === 'REJECTED') return <Redirect href="/rejected" />;
  if (!allowed.includes(user.role)) return <Redirect href="/home" />;
  return <>{children}</>;
}
