import { create } from 'zustand';
import type { AppMode } from '@/types/app';

interface AppState {
  selectedMode: AppMode | null;
  supabaseReachable: boolean | null;
  lastError: string | null;
  setSelectedMode: (mode: AppMode | null) => void;
  setSupabaseStatus: (reachable: boolean, error?: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  selectedMode: null,
  supabaseReachable: null,
  lastError: null,
  setSelectedMode: (selectedMode) => set({ selectedMode }),
  setSupabaseStatus: (supabaseReachable, lastError = null) =>
    set({ supabaseReachable, lastError }),
}));
