import React from 'react';
import { Tabs } from 'expo-router';
import { RoleGate } from '@/shared/auth/role-gate';
import { floatingTabScreenOptions } from '@/shared/navigation/floating-tabs';

export default function InvestorLayout() {
  return (
    <RoleGate allowed={['INVESTOR']}>
      <Tabs screenOptions={floatingTabScreenOptions}>
        <Tabs.Screen name="investment" options={{ title: 'استثماري' }} />
        <Tabs.Screen name="investor-deals" options={{ title: 'صفقاتي' }} />
        <Tabs.Screen name="investor-profits" options={{ title: 'أرباحي' }} />
        <Tabs.Screen name="more" options={{ title: 'المزيد', tabBarLabel: 'المزيد' }} />
      </Tabs>
    </RoleGate>
  );
}
