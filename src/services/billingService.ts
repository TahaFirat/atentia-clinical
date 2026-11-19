import { Capacitor } from '@capacitor/core';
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
export const IOS_ANNUAL_ID = 'ch.atentia.clinical.pro.annual';
export const IOS_WEEKLY_ID = 'ch.atentia.clinical.pro.weekly';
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
  identifier: '$rc_annual' | '$rc_weekly';
  productIdentifier: string;
  planIdentifier?: string;
  title: string;
  priceString: string;
  pricePerWeekEquivalent: string;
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
      // Direct native Apple StoreKit 2 / Google Play Billing 7 when RevenueCat key is not set
      this.mode = 'NATIVE_STOREKIT';
    } else {
      this.mode = 'WEB_DEV';
    }
    this.initialized = true;
  }

  public isWebDevPreviewMode(): boolean {
    return !import.meta.env.PROD && Capacitor.getPlatform() === 'web';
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
          IOS_ANNUAL_ID,
          IOS_WEEKLY_ID,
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

    if (this.mode === 'REVENUECAT') {
      try {
        const offerings: PurchasesOfferings = await Purchases.getOfferings();
        const current = offerings.current;
        if (current && (current.annual || current.weekly)) {
          const mapped: NormalizedPlanOption[] = [];
          if (current.annual) {
            const weeklyEq = (current.annual.product.price / 52).toFixed(2);
            mapped.push({
              identifier: '$rc_annual',
              productIdentifier: current.annual.product.identifier,
              title: current.annual.product.title,
              priceString: current.annual.product.priceString,
              pricePerWeekEquivalent: `${weeklyEq} ${current.annual.product.currencyCode}`,
              hasThreeDayFreeTrial: Boolean(current.annual.product.introPrice),
              rcPackage: current.annual,
            });
          }
          if (current.weekly) {
            mapped.push({
              identifier: '$rc_weekly',
              productIdentifier: current.weekly.product.identifier,
              title: current.weekly.product.title,
              priceString: current.weekly.product.priceString,
              pricePerWeekEquivalent: current.weekly.product.priceString,
              hasThreeDayFreeTrial: false,
              rcPackage: current.weekly,
            });
          }
          return mapped;
        }
      } catch {
        // Proceed to Native StoreKit 2 query
      }
    }

    if (this.mode === 'NATIVE_STOREKIT') {
      const targetIds =
        platform === 'android'
          ? [ANDROID_ANNUAL_ID, ANDROID_WEEKLY_ID]
          : [IOS_ANNUAL_ID, IOS_WEEKLY_ID];
      try {
        const { products } = await NativePurchases.getProducts({
          productIdentifiers: targetIds,
          productType: PURCHASE_TYPE.SUBS,
        });
        if (products.length > 0) {
          const sorted = [...products].sort((a, b) => {
            const aAnnual =
              a.identifier === IOS_ANNUAL_ID || a.identifier === ANDROID_ANNUAL_ID ? 0 : 1;
            const bAnnual =
              b.identifier === IOS_ANNUAL_ID || b.identifier === ANDROID_ANNUAL_ID ? 0 : 1;
            return aAnnual - bAnnual;
          });

          return sorted.map((p) => {
            const isAnnual =
              p.identifier === IOS_ANNUAL_ID || p.identifier === ANDROID_ANNUAL_ID;
            const weeklyEq = isAnnual
              ? `${(p.price / 52).toFixed(2)} ${p.currencyCode}`
              : p.priceString;
            return {
              identifier: isAnnual ? '$rc_annual' : '$rc_weekly',
              productIdentifier: p.identifier,
              planIdentifier:
                platform === 'android'
                  ? isAnnual
                    ? 'annual-autorenew'
                    : 'weekly-autorenew'
                  : undefined,
              title:
                p.title ||
                (isAnnual
                  ? locale === 'tr'
                    ? 'Yıllık Tam Protokol'
                    : 'Annual Full Protocol'
                  : locale === 'tr'
                    ? 'Haftalık Esnek Erişim'
                    : 'Weekly Flexible Access'),
              priceString: p.priceString,
              pricePerWeekEquivalent: weeklyEq,
              hasThreeDayFreeTrial: isAnnual,
              rcPackage: null,
            };
          });
        }
      } catch {
        // Fallback display labels when store products are still propagating
      }
    }

    const annualProdId = platform === 'android' ? ANDROID_ANNUAL_ID : IOS_ANNUAL_ID;
    const weeklyProdId = platform === 'android' ? ANDROID_WEEKLY_ID : IOS_WEEKLY_ID;

    return locale === 'tr'
      ? [
          {
            identifier: '$rc_annual',
            productIdentifier: annualProdId,
            planIdentifier: platform === 'android' ? 'annual-autorenew' : undefined,
            title: 'Yıllık Tam Protokol',
            priceString: '₺999,99 / yıl',
            pricePerWeekEquivalent: '₺19,23 / hafta',
            hasThreeDayFreeTrial: true,
            rcPackage: null,
          },
          {
            identifier: '$rc_weekly',
            productIdentifier: weeklyProdId,
            planIdentifier: platform === 'android' ? 'weekly-autorenew' : undefined,
            title: 'Haftalık Esnek Erişim',
            priceString: '₺99,99 / hafta',
            pricePerWeekEquivalent: '₺99,99 / hafta',
            hasThreeDayFreeTrial: false,
            rcPackage: null,
          },
        ]
      : [
          {
            identifier: '$rc_annual',
            productIdentifier: annualProdId,
            planIdentifier: platform === 'android' ? 'annual-autorenew' : undefined,
            title: 'Annual Full Protocol',
            priceString: '$29.99 / year',
            pricePerWeekEquivalent: '$0.58 / week',
            hasThreeDayFreeTrial: true,
            rcPackage: null,
          },
          {
            identifier: '$rc_weekly',
            productIdentifier: weeklyProdId,
            planIdentifier: platform === 'android' ? 'weekly-autorenew' : undefined,
            title: 'Weekly Flexible Access',
            priceString: '$4.99 / week',
            pricePerWeekEquivalent: '$4.99 / week',
            hasThreeDayFreeTrial: false,
            rcPackage: null,
          },
        ];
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

    // Strict Production Lock: Demo bypass is strictly disabled on native platforms and in PROD builds.
    if (!import.meta.env.PROD && Capacitor.getPlatform() === 'web') {
      const devState: CachedEntitlementState = {
        isActive: true,
        expirationDateIso: new Date(Date.now() + 86400000).toISOString(),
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
        source: 'OFFLINE_GRACE_CACHE',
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
