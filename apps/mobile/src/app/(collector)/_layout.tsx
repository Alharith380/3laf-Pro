import React from 'react';
import { Tabs } from 'expo-router';
import { RoleGate } from '@/shared/auth/role-gate';
import { floatingTabScreenOptions } from '@/shared/navigation/floating-tabs';

export default function CollectorLayout() {
  return (
    <RoleGate allowed={['MILK_COLLECTOR']}>
      <Tabs screenOptions={floatingTabScreenOptions}>
        <Tabs.Screen name="farmers" options={{ title: 'الفلاحون' }} />
        <Tabs.Screen name="guarantee-list" options={{ title: 'الكفالات' }} />
        <Tabs.Screen name="guarantee-sign" options={{ title: 'توقيع كفالة', tabBarButton: () => null }} />
        <Tabs.Screen name="collect-debt" options={{ title: 'التحصيل' }} />
        <Tabs.Screen name="commission" options={{ title: 'العمولة' }} />
        <Tabs.Screen name="more" options={{ title: 'المزيد', tabBarLabel: 'المزيد' }} />
      </Tabs>
    </RoleGate>
  );
}
