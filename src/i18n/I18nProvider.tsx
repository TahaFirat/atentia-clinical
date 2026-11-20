import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { AppLocale, AppTheme } from '../types/scoring';
import type { TranslationSchema } from './schema';
import { trLocale } from './locales/tr';
import { enLocale } from './locales/en';
import { db, PRIMARY_PROFILE_ID } from '../db/database';

const PREF_LOCALE_KEY = 'atentia_locale_v1';
const PREF_THEME_KEY = 'atentia_theme_v1';

function detectSystemLocale(): AppLocale {
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('tr') ? 'tr' : 'en';
  }
  return 'tr';
}

function applyThemeToDocument(theme: AppTheme): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', theme);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  const bgHex = theme === 'dark' ? '#0B1220' : '#F4F7FB';
  if (metaTheme) {
    metaTheme.setAttribute('content', bgHex);
  }
  if (Capacitor.isNativePlatform()) {
    void StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    }).catch(() => undefined);
    void StatusBar.setBackgroundColor({ color: bgHex }).catch(() => undefined);
  }
}

interface I18nContextValue {
  locale: AppLocale;
  theme: AppTheme;
  t: TranslationSchema;
  setLocale: (next: AppLocale) => Promise<void>;
  setTheme: (next: AppTheme) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<AppLocale>(() => {
    const initial = detectSystemLocale();
    if (typeof document !== 'undefined') {
      document.documentElement.lang = initial;
    }
    return initial;
  });
  const [theme, setThemeState] = useState<AppTheme>('light');

  useEffect(() => {
    let active = true;
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
    void (async () => {
      try {
        const [savedLocale, savedTheme] = await Promise.all([
          Preferences.get({ key: PREF_LOCALE_KEY }),
          Preferences.get({ key: PREF_THEME_KEY }),
        ]);
        if (!active) return;

        const resolvedLocale: AppLocale =
          savedLocale.value === 'tr' || savedLocale.value === 'en'
            ? savedLocale.value
            : detectSystemLocale();

        const resolvedTheme: AppTheme =
          savedTheme.value === 'dark' || savedTheme.value === 'light'
            ? savedTheme.value
            : 'light';

        setLocaleState(resolvedLocale);
        setThemeState(resolvedTheme);
        document.documentElement.lang = resolvedLocale;
        applyThemeToDocument(resolvedTheme);
      } catch {
        if (typeof document !== 'undefined') {
          document.documentElement.lang = detectSystemLocale();
        }
        applyThemeToDocument('light');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const setLocale = useCallback(async (next: AppLocale) => {
    setLocaleState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
    await Preferences.set({ key: PREF_LOCALE_KEY, value: next });
    try {
      await db.userProfile.update(PRIMARY_PROFILE_ID, { locale: next });
    } catch {
      // Profile may not be created yet
    }
  }, []);

  const setTheme = useCallback(async (next: AppTheme) => {
    setThemeState(next);
    applyThemeToDocument(next);
    await Preferences.set({ key: PREF_THEME_KEY, value: next });
    try {
      await db.userProfile.update(PRIMARY_PROFILE_ID, { theme: next });
    } catch {
      // Profile may not be created yet
    }
  }, []);

  const t = useMemo<TranslationSchema>(
    () => (locale === 'tr' ? trLocale : enLocale),
    [locale]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      theme,
      t,
      setLocale,
      setTheme,
    }),
    [locale, theme, t, setLocale, setTheme]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
