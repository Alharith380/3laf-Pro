import React from 'react';
import { Tabs } from 'expo-router';
import { RoleGate } from '@/shared/auth/role-gate';
import { floatingTabScreenOptions } from '@/shared/navigation/floating-tabs';

export default function TraderLayout() {
  return (
    <RoleGate allowed={['TRADER']}>
      <Tabs screenOptions={floatingTabScreenOptions}>
        <Tabs.Screen name="shipments" options={{ title: 'شحناتي' }} />
        <Tabs.Screen name="shipment-form" options={{ title: 'شحنة جديدة', tabBarButton: () => null }} />
        <Tabs.Screen name="shipment-detail" options={{ title: 'تفاصيل الشحنة', tabBarButton: () => null }} />
        <Tabs.Screen name="more" options={{ title: 'المزيد', tabBarLabel: 'المزيد' }} />
      </Tabs>
    </RoleGate>
  );
}
