import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AuthEmailForm } from '@/features/auth/components/AuthEmailForm';
import type { AppMode } from '@/types/app';

export default function RegisterScreen() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const resolvedMode: AppMode = mode === 'owner' ? 'owner' : 'customer';

  return <AuthEmailForm mode={resolvedMode} intent="register" />;
}
