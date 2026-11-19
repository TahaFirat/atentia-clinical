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

export interface CachedEntitlementState {
  isActive: boolean;
  expirationDateIso: string | null;
  lastVerifiedEpochMs: number;
  source: 'REVENUECAT_LIVE' | 'STOREKIT2_DIRECT' | 'OFFLINE_GRACE_CACHE' | 'WEB_DEV_ONLY';
}

export interface NormalizedPlanOption {
  identifier: '$rc_monthly';
  productIdentifier: string;
  planIdentifier?: string;
  title: string;
  priceString: string;
  dailyEquivalentString: string;
  hasThreeDayFreeTrial: boolean;
  rcPackage: PurchasesPackage | null;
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

  public async loadSinglePlanOption(locale: AppLocale): Promise<NormalizedPlanOption> {
    await this.initialize();
    const platform = Capacitor.getPlatform();

    if (this.mode === 'REVENUECAT') {
      try {
        const offerings: PurchasesOfferings = await Purchases.getOfferings();
        const pkg = offerings.current?.monthly ?? offerings.current?.availablePackages[0];
        if (pkg) {
          const daily = (pkg.product.price / 30).toFixed(2);
          return {
            identifier: '$rc_monthly',
            productIdentifier: pkg.product.identifier,
            title: pkg.product.title,
            priceString: pkg.product.priceString,
            dailyEquivalentString: `${daily} ${pkg.product.currencyCode}`,
            hasThreeDayFreeTrial: true,
            rcPackage: pkg,
          };
        }
      } catch {
        // Proceed to Native StoreKit 2 query
      }
    }

    if (this.mode === 'NATIVE_STOREKIT') {
      const targetId = platform === 'android' ? ANDROID_MONTHLY_ID : IOS_MONTHLY_ID;
      try {
        const { products } = await NativePurchases.getProducts({
          productIdentifiers: [targetId],
          productType: PURCHASE_TYPE.SUBS,
        });
        const p = products[0];
        if (p) {
          const daily = `${(p.price / 30).toFixed(2)} ${p.currencyCode}`;
          return {
            identifier: '$rc_monthly',
            productIdentifier: p.identifier,
            planIdentifier: platform === 'android' ? 'monthly-autorenew' : undefined,
            title:
              p.title ||
              (locale === 'tr' ? 'Atentia Pro Tam Erişim' : 'Atentia Pro Full Access'),
            priceString: p.priceString,
            dailyEquivalentString: daily,
            hasThreeDayFreeTrial: true,
            rcPackage: null,
          };
        }
      } catch {
        // Fallback display below
      }
    }

    const prodId = platform === 'android' ? ANDROID_MONTHLY_ID : IOS_MONTHLY_ID;
    return locale === 'tr'
      ? {
          identifier: '$rc_monthly',
          productIdentifier: prodId,
          planIdentifier: platform === 'android' ? 'monthly-autorenew' : undefined,
          title: 'Atentia Pro Tam Erişim',
          priceString: '₺99,99 / ay',
          dailyEquivalentString: 'Günde sadece ₺3,33',
          hasThreeDayFreeTrial: true,
          rcPackage: null,
        }
      : {
          identifier: '$rc_monthly',
          productIdentifier: prodId,
          planIdentifier: platform === 'android' ? 'monthly-autorenew' : undefined,
          title: 'Atentia Pro Full Access',
          priceString: '$3.99 / month',
          dailyEquivalentString: 'Just $0.13 / day',
          hasThreeDayFreeTrial: true,
          rcPackage: null,
        };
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
          productType: PURCHASE_TYPE.SUBS,
          quantity: 1,
        });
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
      const devState: CachedEntitlementState = {
        isActive: true,
        expirationDateIso: new Date(Date.now() + 86400000 * 30).toISOString(),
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
