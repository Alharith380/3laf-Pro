import { I18nManager } from 'react-native';

export function ensureRTL(): void {
  if (!I18nManager.isRTL) I18nManager.forceRTL(true);
}

export const rtl = { textAlign: 'right' as const, writingDirection: 'rtl' as const };
