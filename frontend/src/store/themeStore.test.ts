import { describe, it, expect, beforeEach, vi } from 'vitest';
import { applyTheme, resolveTheme, useThemeStore } from './themeStore';

const mockMatchMedia = (light: boolean) => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: light,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
};

describe('themeStore', () => {
  beforeEach(() => {
    document.documentElement.classList.remove('light');
    document.documentElement.style.colorScheme = '';
    useThemeStore.setState({ theme: 'dark', resolvedTheme: 'dark' });
  });

  it('default é escuro', () => {
    expect(useThemeStore.getState().theme).toBe('dark');
    expect(resolveTheme('dark')).toBe('dark');
    expect(resolveTheme('light')).toBe('light');
  });

  it('applyTheme alterna a classe light e o color-scheme', () => {
    expect(applyTheme('light')).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('light');

    expect(applyTheme('dark')).toBe('dark');
    expect(document.documentElement.classList.contains('light')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('system resolve via prefers-color-scheme', () => {
    mockMatchMedia(true);
    expect(resolveTheme('system')).toBe('light');
    mockMatchMedia(false);
    expect(resolveTheme('system')).toBe('dark');
  });

  it('setTheme aplica imediatamente e persiste a preferência', () => {
    useThemeStore.getState().setTheme('light');
    expect(useThemeStore.getState().theme).toBe('light');
    expect(useThemeStore.getState().resolvedTheme).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);

    const persisted = JSON.parse(localStorage.getItem('fincontrol-theme') ?? '{}');
    expect(persisted.state.theme).toBe('light');
    expect(persisted.state.resolvedTheme).toBeUndefined();
  });
});
