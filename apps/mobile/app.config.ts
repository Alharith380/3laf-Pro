import type { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'علاف +',
  slug: 'allaf-plus-field',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'allaf',
  userInterfaceStyle: 'light',
  ios: { supportsTablet: true, bundleIdentifier: 'plus.allaf.mobile' },
  android: { package: 'plus.allaf.mobile', adaptiveIcon: { backgroundColor: '#F8F4E9' } },
  plugins: ['expo-router', 'expo-secure-store', 'expo-notifications', ['expo-image-picker', { photosPermission: 'تستخدم صور الشحنة والأدلة لإثبات العملية.' }]],
  experiments: { typedRoutes: false },
  extra: { apiBasePath: '/api/v1' },
};

export default config;
