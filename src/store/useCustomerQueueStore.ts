import { create } from 'zustand';
import { fetchCustomerActiveTokens, formatQueueError } from '@/features/queue/queueService';
import type { QueueToken } from '@/types/app';

interface CustomerQueueState {
  activeTokens: QueueToken[];
  loading: boolean;
  error: string | null;
  loadActiveTokens: (customerId: string) => Promise<QueueToken[]>;
  upsertToken: (token: QueueToken) => void;
  removeToken: (tokenId: string) => void;
  clear: () => void;
}

export const useCustomerQueueStore = create<CustomerQueueState>((set) => ({
  activeTokens: [],
  loading: false,
  error: null,

  loadActiveTokens: async (customerId) => {
    set({ loading: true, error: null });
    try {
      const tokens = await fetchCustomerActiveTokens(customerId);
      set({ activeTokens: tokens, loading: false, error: null });
      return tokens;
    } catch (error) {
      set({ loading: false, error: formatQueueError(error) });
      return [];
    }
  },

  upsertToken: (token) =>
    set((state) => {
      const isActive =
        token.status === 'waiting' || token.status === 'called' || token.status === 'serving';
      if (!isActive) {
        return { activeTokens: state.activeTokens.filter((t) => t.id !== token.id) };
      }

      const exists = state.activeTokens.some((t) => t.id === token.id);
      const next = exists
        ? state.activeTokens.map((t) => (t.id === token.id ? { ...t, ...token } : t))
        : [token, ...state.activeTokens];

      return { activeTokens: next };
    }),

  removeToken: (tokenId) =>
    set((state) => ({
      activeTokens: state.activeTokens.filter((t) => t.id !== tokenId),
    })),

  clear: () => set({ activeTokens: [], loading: false, error: null }),
}));
