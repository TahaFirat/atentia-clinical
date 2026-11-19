import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';

export const LEGAL_URLS = {
  privacyPolicy: 'https://tahafirat.github.io/atentia-legal/privacy.html',
  termsOfUse: 'https://tahafirat.github.io/atentia-legal/terms.html',
  support: 'https://tahafirat.github.io/atentia-legal/support.html',
} as const;

export async function openExternalLegalUrl(url: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Browser.open({ url });
      return;
    } catch {
      // Fallback to window.open
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
