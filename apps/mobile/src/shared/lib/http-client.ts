import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { getToken } from '@/shared/storage/secure-store';
import { createIdempotencyKey } from '@/shared/lib/idempotency';

const configured = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
const configuredOrigin = process.env.EXPO_PUBLIC_API_ORIGIN?.replace(/\/$/, '');
const metroHost = Constants.expoConfig?.hostUri ?? Constants.expoGoConfig?.debuggerHost;
const detectedHost = metroHost?.split(':')[0];
const localHost = detectedHost ?? (Platform.OS === 'android' ? '10.0.2.2' : 'localhost');
export const API_BASE_URL = configured ?? (configuredOrigin ? `${configuredOrigin}/api/v1` : `http://${localHost}:3000/api/v1`);

export class ApiError extends Error {
  constructor(public code: string, message: string, public status: number, public details: unknown[] = []) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown; auth?: boolean; idempotencyKey?: string };

async function unwrap(response: Response) {
  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  if (!response.ok || payload?.success === false) {
    const error = payload?.error ?? {};
    throw new ApiError(error.code ?? 'BAD_REQUEST', error.message ?? 'Request failed', response.status, error.details ?? []);
  }
  return payload?.data !== undefined ? payload.data : payload;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, auth = true, idempotencyKey, headers, ...init } = options;
  const token = auth ? await getToken() : null;
  const response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-Request-Id': createIdempotencyKey(),
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return unwrap(response) as Promise<T>;
}

/** The live API accepts JSON media uploads, not the mock server's multipart form. */
export function uploadMedia(file: { fileName: string; contentBase64: string }): Promise<{ id: string; url: string }> {
  return apiRequest<{ id: string; url: string }>('/media', { method: 'POST', body: file });
}
