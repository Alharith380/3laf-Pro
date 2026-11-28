import React from 'react';
import { Tabs } from 'expo-router';
import { RoleGate } from '@/shared/auth/role-gate';
import { floatingTabScreenOptions } from '@/shared/navigation/floating-tabs';

export default function FarmerLayout() {
  return (
    <RoleGate allowed={['FARMER']}>
      <Tabs screenOptions={floatingTabScreenOptions}>
        <Tabs.Screen name="account" options={{ title: 'حسابي' }} />
        <Tabs.Screen name="feed-request" options={{ title: 'طلب علف' }} />
        <Tabs.Screen name="consignment-drop" options={{ title: 'الأمانة' }} />
        <Tabs.Screen name="consignment-detail" options={{ href: null, title: 'تفاصيل الأمانة' }} />
        <Tabs.Screen name="more" options={{ title: 'المزيد', tabBarLabel: 'المزيد' }} />
      </Tabs>
    </RoleGate>
  );
}
