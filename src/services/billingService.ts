import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { Preferences } from '@capacitor/preferences';
import {
  Purchases,
  LOG_LEVEL,
  type PurchasesOfferings,
  type PurchasesPackage,
  type CustomerInfo,
} from '@revenuecat/purchases-capacitor';
import { NativePurchases, PURCHASE_TYPE } from '@capgo/native-purchases';
import { db } from '../db/database';
import type { AppLocale } from '../types/scoring';

export const ENTITLEMENT_ID = 'cognitive_integrity_pro';
export const IOS_MONTHLY_ID = 'ch.atentia.clinical.pro.monthly';
export const IOS_ANNUAL_ID = 'ch.atentia.clinical.pro.annual';
export const IOS_WEEKLY_ID = 'ch.atentia.clinical.pro.weekly';
export const ANDROID_MONTHLY_ID = 'atentia_pro_monthly';
export const ANDROID_ANNUAL_ID = 'atentia_pro_annual';
export const ANDROID_WEEKLY_ID = 'atentia_pro_weekly';

const CACHE_KEY_ENTITLEMENT = 'atentia_entitlement_cache_v1';
const DB_ENTITLEMENT_ROW_ID = 'primary_entitlement';
const OFFLINE_GRACE_MS = 72 * 60 * 60 * 1000;

export type PlanIdentifier = '$rc_annual' | '$rc_monthly';

export interface CachedEntitlementState {
  isActive: boolean;
  expirationDateIso: string | null;
  lastVerifiedEpochMs: number;
  source: 'REVENUECAT_LIVE' | 'STOREKIT2_DIRECT' | 'OFFLINE_GRACE_CACHE' | 'WEB_DEV_ONLY';
}

export interface NormalizedPlanOption {
  identifier: PlanIdentifier;
  productIdentifier: string;
  planIdentifier?: string;
  offerToken?: string;
  title: string;
  subtitle: string;
  priceString: string;
  monthlyEquivalentString: string;
  dailyEquivalentString: string;
  savingsBadge: string | null;
  hasThreeDayFreeTrial: boolean;
  isDefaultSelected: boolean;
  rcPackage: PurchasesPackage | null;
}

function buildFallbackPlans(
  locale: AppLocale,
  platform: string
): [NormalizedPlanOption, NormalizedPlanOption] {
  const annualProdId = platform === 'android' ? ANDROID_ANNUAL_ID : IOS_ANNUAL_ID;
  const monthlyProdId = platform === 'android' ? ANDROID_MONTHLY_ID : IOS_MONTHLY_ID;
  const isTr = locale === 'tr';

  const annual: NormalizedPlanOption = {
    identifier: '$rc_annual',
    productIdentifier: annualProdId,
    planIdentifier: platform === 'android' ? 'annual-autorenew' : undefined,
    title: isTr ? 'Yıllık Süper Avantaj' : 'Annual Super Value',
    subtitle: isTr
      ? 'İlk 3 Gün Ücretsiz · Ayda sadece ₺41,66'
      : 'First 3 Days Free · Just $1.66/mo',
    priceString: isTr ? '₺499,99 / yıl' : '$19.99 / year',
    monthlyEquivalentString: isTr ? 'Ayda sadece ₺41,66' : 'Just $1.66 / mo',
    dailyEquivalentString: isTr ? 'Günde sadece ₺1,37' : 'Just $0.05 / day',
    savingsBadge: isTr ? '%58 Tasarruf' : 'SAVE 58%',
    hasThreeDayFreeTrial: true,
    isDefaultSelected: true,
    rcPackage: null,
  };

  const monthly: NormalizedPlanOption = {
    identifier: '$rc_monthly',
    productIdentifier: monthlyProdId,
    planIdentifier: platform === 'android' ? 'monthly-autorenew' : undefined,
    title: isTr ? 'Aylık Esnek' : 'Monthly Flexible',
    subtitle: isTr
      ? 'İlk 3 Gün Ücretsiz · İstediğin an iptal'
      : 'First 3 Days Free · Cancel anytime',
    priceString: isTr ? '₺99,99 / ay' : '$3.99 / month',
    monthlyEquivalentString: isTr ? '₺99,99 / ay' : '$3.99 / mo',
    dailyEquivalentString: isTr ? 'Günde sadece ₺3,33' : 'Just $0.13 / day',
    savingsBadge: null,
    hasThreeDayFreeTrial: true,
    isDefaultSelected: false,
    rcPackage: null,
  };

  return [annual, monthly];
}

class BillingService {
  private initialized = false;
  private mode: 'REVENUECAT' | 'NATIVE_STOREKIT' | 'WEB_DEV' = 'WEB_DEV';

  public async initialize(): Promise<void> {
    if (this.initialized) return;
    const platform = Capacitor.getPlatform();
    const iosKey = import.meta.env.VITE_REVENUECAT_IOS_KEY as string | undefined;
    const androidKey = import.meta.env.VITE_REVENUECAT_ANDROID_KEY as string | undefined;
    const activeApiKey =
      platform === 'ios' ? iosKey : platform === 'android' ? androidKey : undefined;

    if (
      (platform === 'ios' || platform === 'android') &&
      activeApiKey &&
      activeApiKey.trim().length > 8
    ) {
      try {
        await Purchases.setLogLevel({ level: LOG_LEVEL.WARN });
        await Purchases.configure({ apiKey: activeApiKey.trim() });
        this.mode = 'REVENUECAT';
      } catch {
        this.mode = 'NATIVE_STOREKIT';
      }
    } else if (platform === 'ios' || platform === 'android') {
      this.mode = 'NATIVE_STOREKIT';
    } else {
      this.mode = 'WEB_DEV';
    }
    this.initialized = true;
  }

  public isWebDevPreviewMode(): boolean {
    return !import.meta.env.PROD && Capacitor.getPlatform() === 'web';
  }

  public async openStoreSubscriptionManagement(): Promise<void> {
    const platform = Capacitor.getPlatform();
    const url =
      platform === 'android'
        ? 'https://play.google.com/store/account/subscriptions?package=ch.atentia.clinical'
        : 'https://apps.apple.com/account/subscriptions';
    if (Capacitor.isNativePlatform()) {
      try {
        await NativePurchases.manageSubscriptions();
        return;
      } catch {
        // fall through to store URL
      }
      try {
        await Browser.open({ url });
        return;
      } catch {
        // Fallback below
      }
    }
    if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  public async checkEntitlementStatus(): Promise<CachedEntitlementState> {
    await this.initialize();

    if (this.mode === 'REVENUECAT') {
      try {
        const { customerInfo } = await Purchases.getCustomerInfo();
        return await this.persistRevenueCatInfo(customerInfo);
      } catch {
        return await this.readCachedEntitlement();
      }
    }

    if (this.mode === 'NATIVE_STOREKIT') {
      try {
        const { purchases } = await NativePurchases.getPurchases({
          productType: PURCHASE_TYPE.SUBS,
          onlyCurrentEntitlements: true,
        });
        const validIds = new Set([
          IOS_MONTHLY_ID,
          IOS_ANNUAL_ID,
          IOS_WEEKLY_ID,
          ANDROID_MONTHLY_ID,
          ANDROID_ANNUAL_ID,
          ANDROID_WEEKLY_ID,
        ]);
        const validSub = purchases.find(
          (tx) =>
            validIds.has(tx.productIdentifier) &&
            Boolean(tx.transactionId) &&
            tx.isActive !== false
        );
        if (validSub) {
          const state: CachedEntitlementState = {
            isActive: true,
            expirationDateIso: validSub.expirationDate ?? null,
            lastVerifiedEpochMs: Date.now(),
            source: 'STOREKIT2_DIRECT',
          };
          await this.writeStateToStorage(state);
          return state;
        }
      } catch {
        return await this.readCachedEntitlement();
      }
    }

    return await this.readCachedEntitlement();
  }

  public async loadPlanOptions(locale: AppLocale): Promise<NormalizedPlanOption[]> {
    await this.initialize();
    const platform = Capacitor.getPlatform();
    const [fallbackAnnual, fallbackMonthly] = buildFallbackPlans(locale, platform);
    const isTr = locale === 'tr';

    if (this.mode === 'REVENUECAT') {
      try {
        const offerings: PurchasesOfferings = await Purchases.getOfferings();
        const available = offerings.current?.availablePackages ?? [];
        const annualPkg =
          offerings.current?.annual ??
          available.find(
            (p) =>
              p.identifier === '$rc_annual' ||
              p.product.identifier === IOS_ANNUAL_ID ||
              p.product.identifier === ANDROID_ANNUAL_ID
          ) ??
          null;
        const monthlyPkg =
          offerings.current?.monthly ??
          available.find(
            (p) =>
              p.identifier === '$rc_monthly' ||
              p.product.identifier === IOS_MONTHLY_ID ||
              p.product.identifier === ANDROID_MONTHLY_ID
          ) ??
          null;

        const mappedAnnual: NormalizedPlanOption = annualPkg
          ? {
              identifier: '$rc_annual',
              productIdentifier: annualPkg.product.identifier,
              planIdentifier: fallbackAnnual.planIdentifier,
              title: fallbackAnnual.title,
              subtitle: isTr
                ? `İlk 3 Gün Ücretsiz · Ayda sadece ${(annualPkg.product.price / 12).toFixed(2)} ${annualPkg.product.currencyCode}`
                : `First 3 Days Free · Just ${(annualPkg.product.price / 12).toFixed(2)} ${annualPkg.product.currencyCode}/mo`,
              priceString: `${annualPkg.product.priceString} / ${isTr ? 'yıl' : 'year'}`,
              monthlyEquivalentString: isTr
                ? `Ayda sadece ${(annualPkg.product.price / 12).toFixed(2)} ${annualPkg.product.currencyCode}`
                : `Just ${(annualPkg.product.price / 12).toFixed(2)} ${annualPkg.product.currencyCode}/mo`,
              dailyEquivalentString: `${(annualPkg.product.price / 365).toFixed(2)} ${annualPkg.product.currencyCode}`,
              savingsBadge: fallbackAnnual.savingsBadge,
              hasThreeDayFreeTrial: true,
              isDefaultSelected: true,
              rcPackage: annualPkg,
            }
          : fallbackAnnual;

        const mappedMonthly: NormalizedPlanOption = monthlyPkg
          ? {
              identifier: '$rc_monthly',
              productIdentifier: monthlyPkg.product.identifier,
              planIdentifier: fallbackMonthly.planIdentifier,
              title: fallbackMonthly.title,
              subtitle: fallbackMonthly.subtitle,
              priceString: `${monthlyPkg.product.priceString} / ${isTr ? 'ay' : 'month'}`,
              monthlyEquivalentString: `${monthlyPkg.product.priceString} / ${isTr ? 'ay' : 'mo'}`,
              dailyEquivalentString: `${(monthlyPkg.product.price / 30).toFixed(2)} ${monthlyPkg.product.currencyCode}`,
              savingsBadge: null,
              hasThreeDayFreeTrial: true,
              isDefaultSelected: false,
              rcPackage: monthlyPkg,
            }
          : fallbackMonthly;

        return [mappedAnnual, mappedMonthly];
      } catch {
        // Proceed to Native StoreKit 2 / Google Play Billing query
      }
    }

    if (this.mode === 'NATIVE_STOREKIT') {
      const annualTargetId = platform === 'android' ? ANDROID_ANNUAL_ID : IOS_ANNUAL_ID;
      const monthlyTargetId = platform === 'android' ? ANDROID_MONTHLY_ID : IOS_MONTHLY_ID;
      try {
        const { products } = await NativePurchases.getProducts({
          productIdentifiers: [annualTargetId, monthlyTargetId],
          productType: PURCHASE_TYPE.SUBS,
        });
        const pAnnual = products.find((p) => p.identifier === annualTargetId);
        const pMonthly = products.find((p) => p.identifier === monthlyTargetId);

        const mappedAnnual: NormalizedPlanOption = pAnnual
          ? {
              identifier: '$rc_annual',
              productIdentifier: pAnnual.identifier,
              planIdentifier: fallbackAnnual.planIdentifier,
              offerToken: pAnnual.offerToken,
              title: fallbackAnnual.title,
              subtitle: isTr
                ? `İlk 3 Gün Ücretsiz · Ayda sadece ${(pAnnual.price / 12).toFixed(2)} ${pAnnual.currencyCode}`
                : `First 3 Days Free · Just ${(pAnnual.price / 12).toFixed(2)} ${pAnnual.currencyCode}/mo`,
              priceString: `${pAnnual.priceString} / ${isTr ? 'yıl' : 'year'}`,
              monthlyEquivalentString: isTr
                ? `Ayda sadece ${(pAnnual.price / 12).toFixed(2)} ${pAnnual.currencyCode}`
                : `Just ${(pAnnual.price / 12).toFixed(2)} ${pAnnual.currencyCode}/mo`,
              dailyEquivalentString: `${(pAnnual.price / 365).toFixed(2)} ${pAnnual.currencyCode}`,
              savingsBadge: fallbackAnnual.savingsBadge,
              hasThreeDayFreeTrial: true,
              isDefaultSelected: true,
              rcPackage: null,
            }
          : fallbackAnnual;

        const mappedMonthly: NormalizedPlanOption = pMonthly
          ? {
              identifier: '$rc_monthly',
              productIdentifier: pMonthly.identifier,
              planIdentifier: fallbackMonthly.planIdentifier,
              offerToken: pMonthly.offerToken,
              title: fallbackMonthly.title,
              subtitle: fallbackMonthly.subtitle,
              priceString: `${pMonthly.priceString} / ${isTr ? 'ay' : 'month'}`,
              monthlyEquivalentString: `${pMonthly.priceString} / ${isTr ? 'ay' : 'mo'}`,
              dailyEquivalentString: `${(pMonthly.price / 30).toFixed(2)} ${pMonthly.currencyCode}`,
              savingsBadge: null,
              hasThreeDayFreeTrial: true,
              isDefaultSelected: false,
              rcPackage: null,
            }
          : fallbackMonthly;

        return [mappedAnnual, mappedMonthly];
      } catch {
        // Fallback display below
      }
    }

    return [fallbackAnnual, fallbackMonthly];
  }

  public async loadSinglePlanOption(locale: AppLocale): Promise<NormalizedPlanOption> {
    const plans = await this.loadPlanOptions(locale);
    return plans[0]!;
  }

  public async purchasePlan(option: NormalizedPlanOption): Promise<{
    success: boolean;
    cancelled: boolean;
    errorMessage?: string;
  }> {
    await this.initialize();

    if (this.mode === 'REVENUECAT' && option.rcPackage) {
      try {
        const { customerInfo } = await Purchases.purchasePackage({
          aPackage: option.rcPackage,
        });
        const state = await this.persistRevenueCatInfo(customerInfo);
        return { success: state.isActive, cancelled: false };
      } catch (err: unknown) {
        const purchaseErr = err as { userCancelled?: boolean; message?: string };
        if (purchaseErr?.userCancelled) {
          return { success: false, cancelled: true };
        }
        return {
          success: false,
          cancelled: false,
          errorMessage: purchaseErr?.message ?? 'PURCHASE_FAILED',
        };
      }
    }

    if (this.mode === 'NATIVE_STOREKIT') {
      try {
        const tx = await NativePurchases.purchaseProduct({
          productIdentifier: option.productIdentifier,
          planIdentifier: option.planIdentifier,
          offerToken: option.offerToken,
          productType: PURCHASE_TYPE.SUBS,
          quantity: 1,
        });
        const txState = (tx as { purchaseState?: string } | undefined)?.purchaseState;
        if (txState && txState !== 'PURCHASED') {
          return {
            success: false,
            cancelled: false,
            errorMessage: txState === 'PENDING' ? 'PURCHASE_PENDING' : 'PURCHASE_NOT_COMPLETED',
          };
        }
        if (tx && tx.transactionId) {
          const state: CachedEntitlementState = {
            isActive: true,
            expirationDateIso: tx.expirationDate ?? null,
            lastVerifiedEpochMs: Date.now(),
            source: 'STOREKIT2_DIRECT',
          };
          await this.writeStateToStorage(state);
          return { success: true, cancelled: false };
        }
        return {
          success: false,
          cancelled: false,
          errorMessage: 'TRANSACTION_UNVERIFIED',
        };
      } catch (err: unknown) {
        const skErr = err as { message?: string };
        const msg = skErr?.message ?? 'STOREKIT_ERROR';
        const isCancelled = msg.toLowerCase().includes('cancel');
        return {
          success: false,
          cancelled: isCancelled,
          errorMessage: isCancelled ? undefined : msg,
        };
      }
    }

    if (!import.meta.env.PROD && Capacitor.getPlatform() === 'web') {
      // Simulate active 3-day free trial in dev preview mode
      const trialDays = 3;
      const devState: CachedEntitlementState = {
        isActive: true,
        expirationDateIso: new Date(Date.now() + 86400000 * trialDays).toISOString(),
        lastVerifiedEpochMs: Date.now(),
        source: 'WEB_DEV_ONLY',
      };
      await this.writeStateToStorage(devState);
      return { success: true, cancelled: false };
    }

    return { success: false, cancelled: false, errorMessage: 'STORE_UNAVAILABLE' };
  }

  public async restorePurchases(): Promise<{
    restored: boolean;
    errorMessage?: string;
  }> {
    await this.initialize();

    if (this.mode === 'REVENUECAT') {
      try {
        const { customerInfo } = await Purchases.restorePurchases();
        const state = await this.persistRevenueCatInfo(customerInfo);
        return { restored: state.isActive };
      } catch (err: unknown) {
        const restoreErr = err as { message?: string };
        return { restored: false, errorMessage: restoreErr?.message ?? 'RESTORE_FAILED' };
      }
    }

    if (this.mode === 'NATIVE_STOREKIT') {
      try {
        await NativePurchases.restorePurchases();
        const status = await this.checkEntitlementStatus();
        return { restored: status.isActive };
      } catch (err: unknown) {
        const restoreErr = err as { message?: string };
        return { restored: false, errorMessage: restoreErr?.message ?? 'RESTORE_FAILED' };
      }
    }

    const cached = await this.readCachedEntitlement();
    return { restored: cached.isActive };
  }

  public async clearLocalEntitlementCache(): Promise<void> {
    await Preferences.remove({ key: CACHE_KEY_ENTITLEMENT });
    try {
      await db.entitlementCache.delete(DB_ENTITLEMENT_ROW_ID);
    } catch {
      // Ignore if DB closed
    }
  }

  private async persistRevenueCatInfo(
    customerInfo: CustomerInfo
  ): Promise<CachedEntitlementState> {
    const activeEntitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    const state: CachedEntitlementState = {
      isActive: Boolean(activeEntitlement),
      expirationDateIso: activeEntitlement?.expirationDate ?? null,
      lastVerifiedEpochMs: Date.now(),
      source: 'REVENUECAT_LIVE',
    };
    await this.writeStateToStorage(state);
    return state;
  }

  private async writeStateToStorage(state: CachedEntitlementState): Promise<void> {
    await Preferences.set({
      key: CACHE_KEY_ENTITLEMENT,
      value: JSON.stringify(state),
    });
    try {
      await db.entitlementCache.put({
        id: DB_ENTITLEMENT_ROW_ID,
        isActive: state.isActive,
        expirationDateIso: state.expirationDateIso,
        lastVerifiedEpochMs: state.lastVerifiedEpochMs,
        source: state.source,
      });
    } catch {
      // Preferences remains primary fallback
    }
  }

  private async readCachedEntitlement(): Promise<CachedEntitlementState> {
    let parsed: CachedEntitlementState | null = null;
    try {
      const dbRow = await db.entitlementCache.get(DB_ENTITLEMENT_ROW_ID);
      if (dbRow) {
        parsed = {
          isActive: dbRow.isActive,
          expirationDateIso: dbRow.expirationDateIso,
          lastVerifiedEpochMs: dbRow.lastVerifiedEpochMs,
          source: dbRow.source,
        };
      }
    } catch {
      // Fallback to Preferences
    }

    if (!parsed) {
      const { value } = await Preferences.get({ key: CACHE_KEY_ENTITLEMENT });
      if (value) {
        try {
          parsed = JSON.parse(value) as CachedEntitlementState;
        } catch {
          parsed = null;
        }
      }
    }

    if (!parsed) {
      return {
        isActive: false,
        expirationDateIso: null,
        lastVerifiedEpochMs: 0,
        source: 'OFFLINE_GRACE_CACHE',
      };
    }

    if (parsed.source === 'WEB_DEV_ONLY') {
      if (!import.meta.env.PROD && Capacitor.getPlatform() === 'web') {
        return parsed;
      }
      return {
        isActive: false,
        expirationDateIso: null,
        lastVerifiedEpochMs: 0,
        source: 'OFFLINE_GRACE_CACHE',
      };
    }

    const now = Date.now();
    const notExpiredByDate =
      !parsed.expirationDateIso ||
      new Date(parsed.expirationDateIso).getTime() + OFFLINE_GRACE_MS > now;
    const withinWindow = now - parsed.lastVerifiedEpochMs <= 7 * 24 * 60 * 60 * 1000;

    if (parsed.isActive && notExpiredByDate && withinWindow) {
      return {
        isActive: true,
        expirationDateIso: parsed.expirationDateIso,
        lastVerifiedEpochMs: parsed.lastVerifiedEpochMs,
        source: parsed.source,
      };
    }

    return {
      isActive: false,
      expirationDateIso: null,
      lastVerifiedEpochMs: 0,
      source: 'OFFLINE_GRACE_CACHE',
    };
  }
}

export const billingService = new BillingService();
