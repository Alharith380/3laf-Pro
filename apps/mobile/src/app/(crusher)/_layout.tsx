import React from 'react';
import { Tabs } from 'expo-router';
import { RoleGate } from '@/shared/auth/role-gate';
import { floatingTabScreenOptions } from '@/shared/navigation/floating-tabs';

export default function CrusherLayout() {
  return (
    <RoleGate allowed={['CRUSHER']}>
      <Tabs screenOptions={floatingTabScreenOptions}>
        <Tabs.Screen name="delivery-receive" options={{ title: 'الاستلام' }} />
        <Tabs.Screen name="more" options={{ title: 'المزيد', tabBarLabel: 'المزيد' }} />
      </Tabs>
    </RoleGate>
  );
}
