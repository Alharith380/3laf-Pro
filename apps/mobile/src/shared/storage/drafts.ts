import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE } from '@/shared/config/constants';
import type { z } from 'zod';

export async function saveDraft<T>(formId: string, data: T, _schema: z.ZodType<T>): Promise<void> {
  // Incomplete forms remain recoverable. The feature validates the complete draft with zod before submit.
  await AsyncStorage.setItem(`${STORAGE.draftPrefix}${formId}`, JSON.stringify(data));
}

export async function readDraft<T>(formId: string, _schema: z.ZodType<T>): Promise<T | null> {
  const raw = await AsyncStorage.getItem(`${STORAGE.draftPrefix}${formId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function deleteDraft(formId: string): Promise<void> {
  await AsyncStorage.removeItem(`${STORAGE.draftPrefix}${formId}`);
}
