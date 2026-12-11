import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = 'dark' | 'light';

// Resolve a preferência para o tema efetivo. 'system' segue o
// prefers-color-scheme do sistema operacional.
export const resolveTheme = (preference: ThemePreference): ResolvedTheme => {
  if (preference !== 'system') return preference;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
};

// Aplica o tema no <html>: classe 'light' (o CSS claro vive sob ela) e
// color-scheme para controles nativos (scrollbar, inputs de data etc.).
export const applyTheme = (preference: ThemePreference): ResolvedTheme => {
  const resolved = resolveTheme(preference);
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('light', resolved === 'light');
    document.documentElement.style.colorScheme = resolved;
  }
  return resolved;
};

interface ThemeState {
  currency: 'BRL' | 'USD' | 'EUR';
  setCurrency: (currency: 'BRL' | 'USD' | 'EUR') => void;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (theme: ThemePreference) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      currency: 'BRL',
      setCurrency: (currency) => set({ currency }),
      // Default escuro: quem já usa o app não vê mudança nenhuma até
      // escolher outro tema em Configurações.
      theme: 'dark',
      resolvedTheme: 'dark',
      setTheme: (theme) => set({ theme, resolvedTheme: applyTheme(theme) }),
    }),
    {
      name: 'fincontrol-theme',
      partialize: (state) => ({ currency: state.currency, theme: state.theme }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.resolvedTheme = applyTheme(state.theme);
        }
      },
    }
  )
);

// Chamado no bootstrap (main.tsx) antes do primeiro render para aplicar o
// tema salvo o quanto antes e acompanhar mudanças do sistema quando a
// preferência é 'system'. A CSP bloqueia script inline no index.html
// (script-src 'self'), então pode restar um flash breve do tema escuro
// padrão em conexões lentas para quem usa o tema claro.
export const initTheme = (): void => {
  const { theme } = useThemeStore.getState();
  useThemeStore.setState({ resolvedTheme: applyTheme(theme) });
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const media = window.matchMedia('(prefers-color-scheme: light)');
    media.addEventListener('change', () => {
      const current = useThemeStore.getState();
      if (current.theme === 'system') {
        useThemeStore.setState({ resolvedTheme: applyTheme('system') });
      }
    });
  }
};
