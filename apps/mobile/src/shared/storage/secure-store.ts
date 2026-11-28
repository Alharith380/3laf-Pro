import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { STORAGE } from '@/shared/config/constants';

const webTokenKey = `allaf-plus:${STORAGE.tokenKey}`;

function getWebLocalStorage(): Storage | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export async function getToken(): Promise<string | null> {
  const webStorage = getWebLocalStorage();
  if (webStorage) return webStorage.getItem(webTokenKey);
  return SecureStore.getItemAsync(STORAGE.tokenKey);
}

export async function setToken(token: string): Promise<void> {
  const webStorage = getWebLocalStorage();
  if (webStorage) {
    webStorage.setItem(webTokenKey, token);
    return;
  }
  await SecureStore.setItemAsync(STORAGE.tokenKey, token);
}

export async function deleteToken(): Promise<void> {
  const webStorage = getWebLocalStorage();
  if (webStorage) {
    webStorage.removeItem(webTokenKey);
    return;
  }
  await SecureStore.deleteItemAsync(STORAGE.tokenKey);
}
