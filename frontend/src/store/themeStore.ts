import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// O tema do app é sempre escuro (CSS fixo); o antigo toggle de "modo
// escuro" era decorativo e foi removido. Esta store guarda só a moeda.
interface ThemeState {
  currency: 'BRL' | 'USD' | 'EUR';
  setCurrency: (currency: 'BRL' | 'USD' | 'EUR') => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      currency: 'BRL',
      setCurrency: (currency) => set({ currency }),
    }),
    {
      name: 'fincontrol-theme',
    }
  )
);
