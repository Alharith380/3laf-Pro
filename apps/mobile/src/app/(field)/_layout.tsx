import React from 'react';
import { Tabs } from 'expo-router';
import { RoleGate } from '@/shared/auth/role-gate';
import { floatingTabScreenOptions } from '@/shared/navigation/floating-tabs';

export default function FieldLayout() {
  return (
    <RoleGate allowed={['TRADER', 'CRUSHER']}>
      <Tabs screenOptions={floatingTabScreenOptions}>
        <Tabs.Screen name="market" options={{ title: 'السوق' }} />
        <Tabs.Screen name="deals" options={{ title: 'الصفقات' }} />
        <Tabs.Screen name="dispute-new" options={{ title: 'نزاع', tabBarButton: () => null }} />
        <Tabs.Screen name="dispute-detail" options={{ title: 'تفاصيل النزاع', tabBarButton: () => null }} />
        <Tabs.Screen name="book-shipment" options={{ title: 'حجز شحنة', tabBarButton: () => null }} />
        <Tabs.Screen name="deal-detail" options={{ title: 'تفاصيل الصفقة', href: null }} />
        <Tabs.Screen name="more" options={{ title: 'المزيد', tabBarLabel: 'المزيد' }} />
      </Tabs>
    </RoleGate>
  );
}
