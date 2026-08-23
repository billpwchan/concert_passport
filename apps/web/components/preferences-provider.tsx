'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  intlLocale,
  translate,
  type Locale,
  type MessageKey,
  type MessageValues,
  type ResolvedTheme,
  type ThemePreference,
} from '@/lib/i18n';

type PreferencesContextValue = {
  locale: Locale;
  theme: ResolvedTheme;
  appearance: ThemePreference;
  dateLocale: string;
  setLocale: (locale: Locale) => void;
  setAppearance: (appearance: ThemePreference) => void;
  t: (key: MessageKey, values?: MessageValues) => string;
};

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({
  children,
  initialLocale,
  initialAppearance,
  initialResolvedTheme,
}: {
  children: React.ReactNode;
  initialLocale: Locale;
  initialAppearance: ThemePreference;
  initialResolvedTheme: ResolvedTheme;
}) {
  const [locale, updateLocale] = useState<Locale>(initialLocale);
  const [appearance, updateAppearance] = useState<ThemePreference>(initialAppearance);
  const [theme, updateTheme] = useState<ResolvedTheme>(initialResolvedTheme);
  const themeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dataset.locale = locale;
    document.documentElement.dataset.script = locale === 'en' ? 'latin' : 'cjk';
    window.localStorage.setItem('cp_locale', locale);
    document.cookie = `cp_locale=${locale}; path=/; max-age=31536000; samesite=lax`;
  }, [locale]);

  const withThemeTransition = useCallback((commit: () => void) => {
    window.clearTimeout(themeTimer.current);
    const root = document.documentElement;
    const viewTransitionDocument = document as Document & {
      startViewTransition?: (callback: () => void) => { finished: Promise<void> };
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      commit();
      return;
    }

    if (viewTransitionDocument.startViewTransition) {
      root.classList.add('theme-transitioning');
      const transition = viewTransitionDocument.startViewTransition(commit);
      void transition.finished.finally(() => root.classList.remove('theme-transitioning'));
      return;
    }

    root.classList.add('theme-transitioning-fallback');
    commit();
    themeTimer.current = window.setTimeout(() => {
      root.classList.remove('theme-transitioning-fallback');
    }, 320);
  }, []);

  const setAppearance = useCallback((nextAppearance: ThemePreference) => {
    const resolved = nextAppearance === 'system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : nextAppearance;
    withThemeTransition(() => {
      const root = document.documentElement;
      root.dataset.appearance = nextAppearance;
      root.dataset.theme = resolved;
      root.style.colorScheme = resolved;
      flushSync(() => {
        updateAppearance(nextAppearance);
        updateTheme(resolved);
      });
    });
    window.localStorage.setItem('cp_appearance', nextAppearance);
    document.cookie = `cp_appearance=${nextAppearance}; path=/; max-age=31536000; samesite=lax`;
    document.cookie = `cp_theme=${resolved}; path=/; max-age=31536000; samesite=lax`;
  }, [withThemeTransition]);

  useEffect(() => {
    if (appearance !== 'system') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const synchronize = () => {
      const resolved: ResolvedTheme = media.matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
      document.cookie = `cp_theme=${resolved}; path=/; max-age=31536000; samesite=lax`;
      updateTheme(resolved);
    };
    synchronize();
    media.addEventListener('change', synchronize);
    return () => media.removeEventListener('change', synchronize);
  }, [appearance]);

  const value = useMemo<PreferencesContextValue>(
    () => ({
      locale,
      theme,
      appearance,
      dateLocale: intlLocale(locale),
      setLocale: updateLocale,
      setAppearance,
      t: (key, values) => translate(locale, key, values),
    }),
    [appearance, locale, setAppearance, theme],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext);
  if (!context) throw new Error('usePreferences must be used inside PreferencesProvider');
  return context;
}
