import React from 'react';
import { Tabs } from 'expo-router';
import { RoleGate } from '@/shared/auth/role-gate';
import { floatingTabScreenOptions } from '@/shared/navigation/floating-tabs';

export default function CommonLayout() {
  return (
    <RoleGate allowed={['TRADER', 'CRUSHER', 'FARMER', 'MILK_COLLECTOR', 'INVESTOR']}>
      <Tabs screenOptions={floatingTabScreenOptions}>
        <Tabs.Screen name="home" options={{ title: 'الرئيسية', tabBarLabel: 'الرئيسية' }} />
        <Tabs.Screen name="notifications" options={{ title: 'الإشعارات', tabBarLabel: 'الإشعارات' }} />
        <Tabs.Screen name="profile" options={{ title: 'حسابي', tabBarLabel: 'حسابي' }} />
        <Tabs.Screen name="statement" options={{ href: null, title: 'كشف الحساب' }} />
        <Tabs.Screen name="invoices" options={{ href: null, title: 'الفواتير' }} />
        <Tabs.Screen name="payments" options={{ href: null, title: 'المدفوعات' }} />
        <Tabs.Screen name="checkout-status" options={{ href: null, title: 'حالة الدفع' }} />
        <Tabs.Screen name="more" options={{ title: 'المزيد', tabBarLabel: 'المزيد' }} />
      </Tabs>
    </RoleGate>
  );
}
