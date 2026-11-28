import { ERROR_MESSAGES } from '@/shared/config/constants';

export function mapErrorCode(code?: string, fallback = 'تعذّر إتمام العملية، حاول مجدداً'): string {
  if (!code) return fallback;
  return ERROR_MESSAGES[code] ?? fallback;
}
