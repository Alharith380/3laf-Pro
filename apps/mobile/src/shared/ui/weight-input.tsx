import React from 'react';
import { Input } from '@/shared/ui/input';

export function WeightInput(props: React.ComponentProps<typeof Input>) {
  return <Input keyboardType="numeric" placeholder="0" {...props} />;
}
