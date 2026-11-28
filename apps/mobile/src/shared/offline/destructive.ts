import { DESTRUCTIVE } from '@/shared/config/constants';

export function isDestructiveMutation(method: string, path: string): boolean {
  return DESTRUCTIVE.some((entry) => {
    const [expectedMethod, expectedPath] = entry.split(' ');
    const normalized = path.replace(/[a-zA-Z0-9_-]+/g, ':id');
    return expectedMethod === method && (expectedPath === path || expectedPath === normalized || expectedPath.replace(':dealId', ':id') === normalized);
  });
}
