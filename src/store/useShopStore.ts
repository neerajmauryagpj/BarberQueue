import { create } from 'zustand';
import {
  fetchOwnerShop,
  fetchShopServices,
  formatShopError,
} from '@/features/shops/shopService';
import type { Shop, ShopService } from '@/types/app';

interface ShopState {
  shop: Shop | null;
  services: ShopService[];
  loading: boolean;
  loadedForOwnerId: string | null;
  error: string | null;
  loadOwnerShop: (ownerId: string, force?: boolean) => Promise<Shop | null>;
  refreshServices: () => Promise<ShopService[]>;
  setShop: (shop: Shop | null) => void;
  upsertService: (service: ShopService) => void;
  clear: () => void;
}

export const useShopStore = create<ShopState>((set, get) => ({
  shop: null,
  services: [],
  loading: false,
  loadedForOwnerId: null,
  error: null,

  loadOwnerShop: async (ownerId, force = false) => {
    if (!force && get().loadedForOwnerId === ownerId && get().shop !== null) {
      return get().shop;
    }

    set({ loading: true, error: null });
    try {
      const shop = await fetchOwnerShop(ownerId);
      if (!shop) {
        set({
          shop: null,
          services: [],
          loading: false,
          loadedForOwnerId: ownerId,
          error: null,
        });
        return null;
      }

      const services = await fetchShopServices(shop.id);
      set({
        shop,
        services,
        loading: false,
        loadedForOwnerId: ownerId,
        error: null,
      });
      return shop;
    } catch (error) {
      set({
        loading: false,
        error: formatShopError(error),
      });
      return null;
    }
  },

  refreshServices: async () => {
    const shop = get().shop;
    if (!shop) return [];
    const services = await fetchShopServices(shop.id);
    set({ services, error: null });
    return services;
  },

  setShop: (shop) => set({ shop, error: null }),

  upsertService: (service) =>
    set((state) => {
      const exists = state.services.some((s) => s.id === service.id);
      const next = exists
        ? state.services.map((s) => (s.id === service.id ? service : s))
        : [...state.services, service];

      return {
        services: next.sort((a, b) => Number(b.is_active) - Number(a.is_active)),
      };
    }),

  clear: () =>
    set({
      shop: null,
      services: [],
      loading: false,
      loadedForOwnerId: null,
      error: null,
    }),
}));
