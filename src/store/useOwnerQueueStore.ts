import { create } from 'zustand';
import {
  fetchOwnerDashboardSummary,
  fetchShopBarbers,
  fetchTodayShopTokens,
} from '@/features/owner/ownerQueueService';
import { formatQueueError } from '@/features/queue/queueService';
import type { Barber, OwnerDashboardSummary, QueueToken } from '@/types/app';

interface OwnerQueueState {
  tokens: QueueToken[];
  barbers: Barber[];
  summary: OwnerDashboardSummary | null;
  loading: boolean;
  error: string | null;
  loadAll: (shopId: string) => Promise<void>;
  refreshBarbers: (shopId: string) => Promise<Barber[]>;
  upsertBarber: (barber: Barber) => void;
  clear: () => void;
}

export const useOwnerQueueStore = create<OwnerQueueState>((set) => ({
  tokens: [],
  barbers: [],
  summary: null,
  loading: false,
  error: null,

  loadAll: async (shopId) => {
    set({ loading: true, error: null });
    try {
      const [summary, barbers] = await Promise.all([
        fetchOwnerDashboardSummary(shopId),
        fetchShopBarbers(shopId),
      ]);

      const tokens = await fetchTodayShopTokens(shopId, summary.queue_date);
      set({ summary, barbers, tokens, loading: false, error: null });
    } catch (err) {
      set({ loading: false, error: formatQueueError(err) });
    }
  },

  refreshBarbers: async (shopId) => {
    const barbers = await fetchShopBarbers(shopId);
    set({ barbers });
    return barbers;
  },

  upsertBarber: (barber) =>
    set((state) => {
      const exists = state.barbers.some((b) => b.id === barber.id);
      const next = exists
        ? state.barbers.map((b) => (b.id === barber.id ? barber : b))
        : [...state.barbers, barber];

      return {
        barbers: next.sort((a, b) => Number(b.is_active) - Number(a.is_active)),
      };
    }),

  clear: () =>
    set({
      tokens: [],
      barbers: [],
      summary: null,
      loading: false,
      error: null,
    }),
}));
