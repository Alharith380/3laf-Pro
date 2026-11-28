import { StyleSheet } from 'react-native';
import { colors, navShadow } from '@/shared/theme';

const styles = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 14,
    height: 68,
    paddingTop: 7,
    paddingBottom: 7,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    borderRadius: 34,
    backgroundColor: colors.paper,
    ...navShadow,
  },
});

export const floatingTabScreenOptions = {
  headerShown: false,
  tabBarActiveTintColor: colors.green,
  tabBarInactiveTintColor: colors.muted,
  tabBarStyle: styles.tabBar,
  tabBarLabelStyle: { fontWeight: '700' as const, fontFamily: 'IBMPlexSansArabic', fontSize: 10 },
  tabBarHideOnKeyboard: true,
  sceneStyle: { paddingBottom: 88 },
};
