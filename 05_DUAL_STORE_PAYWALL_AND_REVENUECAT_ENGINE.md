# `05_DUAL_STORE_PAYWALL_AND_REVENUECAT_ENGINE.md`
## ATENTIA — Etik Veri-Şeffaflığı Paywall Kurgusu ve Çift Mağaza (`StoreKit 2 Direct` + `@revenuecat/purchases-capacitor`) Abonelik Motoru

---

## 1. ETİK VE YÜKSEK DÖNÜŞÜMLÜ "VERİ-ŞEFFAFLIĞI" PAYWALL KURGUSU

ATENTIA, kullanıcının 75 saniye boyunca emek vererek ürettiği tüm veriyi bulanıklaştırıp rehin tutan (*dark-pattern hard blur*) agresif ödeme duvarlarını reddeder. Bunun yerine **Klinik Kanca + Derin Analitik Katman** ayrımı uygular:

| Veri ve Özellik Katmanı | Erişim Durumu | Kullanıcıya Gösterilen Tam İçerik | Dönüşüm İşlevi |
| :--- | :--- | :--- | :--- |
| **Ham Medyan Tepki Süresi (`ms`)** | **ÜCRETSİZ (Açık)** | PVT-B ve SART Go denemelerinin ham medyan milisaniye değeri (ör. `284 ms`) ve ekran `Hz` bilgisi. | Ölçümün gerçek ve milisaniye hassasiyetinde yapıldığını kanıtlar. |
| **SART Otopilot Hata Sayısı** | **ÜCRETSİZ (Açık)** | `3` adet `No-Go` uyaranından kaçında parmağın duramadığı (ör. `2 / 3 Komisyon Hatası`). | Kullanıcının az önce bizzat yaşadığı motor otopilot hatasını somutlaştırır. |
| **75. Saniye Prospektif Niyet Sonucu** | **ÜCRETSİZ (Açık)** | Sağ üst mühre mi yoksa çeldirici alt butona mı dokunulduğu ve karar gecikmesi (`ms`). | Bağlam geçişi sonrası niyet kaybını yüzleştirir. |
| **0–100 Bilişsel Bütünlük İndeksi & Yaş Persentili** | **ABONELİK (`Pro`)** | 4 ana eksen kırılımı, yaş grubuna göre normatif persentil ($P_{xx}$) ve 9:16 paylaşılabilir Klinik Fiş. | Kişisel konumlandırma ve sosyal/öz-izleme çıktısı. |
| **Donanım-Bağımsız Psikofiziksel Ayrıştırma** | **ABONELİK (`Pro`)** | Ex-Gaussian $\tau$ dikkat kopuşu kuyruğu, WPR ($P_{85}-P_{15}$), EZ-Diffusion ($v, a, T_{er}$), PES ve Net Switch Cost ($\Delta RT$). | Ham sürenin ötesindeki gerçek nöro-bilişsel mekanizmayı açar. |
| **21 Günlük Kişisel Rehabilitasyon Protokolü** | **ABONELİK (`Pro`)** | En zayıf eksene göre ağırlıklandırılmış 21 günlük görev akışı ve iOS/Android sistem sürtünme rehberleri. | "Şimdi bunu nasıl düzelteceğim?" sorusunun adım adım yanıtı. |
| **4 Etkileşimli Nöro-Okülomotor Egzersiz & Haftalık $RCI$** | **ABONELİK (`Pro`)** | *Quiet Eye*, *Anti-Saccade*, *Spatial 2-Back*, *4-2-6 Solunum* motorları ve haftalık $RCI$ istatistiksel gelişim grafiği. | Sürekli kullanım (retention) ve ölçülebilir iyileşme takibi. |

---

## 2. MAĞAZA ÜRÜN KİMLİKLERİ (PRODUCT IDS) VE PAKET YAPILANDIRMASI

Hem Apple App Store Connect hem Google Play Console üzerinde birebir aynı mantıksal adlandırma ile tanımlanacak abonelik ürünleri:

| Parametre | Yıllık Paket (Birincil Seçili — Varsayılan) | Haftalık Paket (Esnek Alternatif) |
| :--- | :--- | :--- |
| **RevenueCat Offering / Package ID** | `default` / `$rc_annual` | `default` / `$rc_weekly` |
| **RevenueCat Entitlement ID** | `cognitive_integrity_pro` | `cognitive_integrity_pro` |
| **iOS App Store Product ID (StoreKit 2)** | `ch.atentia.clinical.pro.annual` | `ch.atentia.clinical.pro.weekly` |
| **Google Play Product & Base Plan ID** | `atentia_pro_annual:annual-autorenew` | `atentia_pro_weekly:weekly-autorenew` |
| **Ücretsiz Deneme (Introductory Offer)** | **3 Gün Ücretsiz Deneme** (`FREE_TRIAL` / `THREE_DAYS`) | Yok (Doğrudan haftalık başlar) |
| **Referans Gösterge Fiyat (Mağazadan Dinamik Okunur)** | `₺999,99 / yıl` (`$29.99 / yr` — haftalık `~₺19,23`) | `₺99,99 / hafta` (`$4.99 / wk`) |

> **KRİTİK APP REVIEW GÜVENLİK KURALI ([Apple Guideline 2.1 & 3.1.2](https://developer.apple.com/app-store/review/guidelines/) & [Google Play Subscriptions Policy](https://support.google.com/googleplay/android-developer/answer/9900533?hl=en)):**
> 1. **Üretim (`Release`) Derlemesinde Sıfır Demo/Bypass Kilidi:** `Capacitor.getPlatform() === 'ios'` veya `'android'` olduğunda üretim derlemesinde (`import.meta.env.PROD`) ücretsiz demo/bypass kilit açma (`WEB_SANDBOX_PREVIEW`) **kesinlikle devre dışıdır**.
> 2. **Çift Motorlu Doğrudan StoreKit 2 Güvencesi:** Eğer `.env` içinde `VITE_REVENUECAT_IOS_KEY` tanımlıysa [RevenueCat Capacitor SDK](https://www.revenuecat.com/docs/getting-started/installation/capacitor) kullanılır; tanımlı değilse uygulama hata vermez veya demo moduna düşmez, [`@capgo/native-purchases`](https://npmjs.com/package/@capgo/native-purchases) üzerinden doğrudan yerleşik **Apple StoreKit 2** (`ch.atentia.clinical.pro.annual` ve `ch.atentia.clinical.pro.weekly`) ve **Google Play Billing 7** ile gerçek mağaza satın alma ve geri yükleme (`Restore Purchases`) penceresini açar!

---

## 3. HİBRİT STOREKIT 2 + REVENUECAT SERVİS MİMARİSİ (`src/services/billingService.ts`)

```typescript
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

export const ENTITLEMENT_ID = 'cognitive_integrity_pro';
export const IOS_ANNUAL_ID = 'ch.atentia.clinical.pro.annual';
export const IOS_WEEKLY_ID = 'ch.atentia.clinical.pro.weekly';
const CACHE_KEY_ENTITLEMENT = 'atentia_entitlement_cache_v1';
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

    if ((platform === 'ios' || platform === 'android') && activeApiKey && activeApiKey.length > 8) {
      await Purchases.setLogLevel({ level: LOG_LEVEL.WARN });
      await Purchases.configure({ apiKey: activeApiKey });
      this.mode = 'REVENUECAT';
    } else if (platform === 'ios' || platform === 'android') {
      // RevenueCat API anahtarı yoksa doğrudan yerleşik StoreKit 2 / Play Billing 7 kullan
      this.mode = 'NATIVE_STOREKIT';
    } else {
      this.mode = 'WEB_DEV';
    }
    this.initialized = true;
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
        const validSub = purchases.find(
          (tx) =>
            (tx.productIdentifier === IOS_ANNUAL_ID || tx.productIdentifier === IOS_WEEKLY_ID) &&
            Boolean(tx.transactionId)
        );
        if (validSub) {
          const state: CachedEntitlementState = {
            isActive: true,
            expirationDateIso: validSub.expirationDate ?? null,
            lastVerifiedEpochMs: Date.now(),
            source: 'STOREKIT2_DIRECT',
          };
          await Preferences.set({ key: CACHE_KEY_ENTITLEMENT, value: JSON.stringify(state) });
          return state;
        }
      } catch {
        return await this.readCachedEntitlement();
      }
    }

    return await this.readCachedEntitlement();
  }

  public async loadPlanOptions(locale: 'tr' | 'en'): Promise<NormalizedPlanOption[]> {
    await this.initialize();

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
        // StoreKit yedeğine devam et
      }
    }

    if (this.mode === 'NATIVE_STOREKIT') {
      try {
        const { products } = await NativePurchases.getProducts({
          productIdentifiers: [IOS_ANNUAL_ID, IOS_WEEKLY_ID],
          productType: PURCHASE_TYPE.SUBS,
        });
        if (products.length > 0) {
          return products.map((p) => {
            const isAnnual = p.identifier === IOS_ANNUAL_ID;
            const weeklyEq = isAnnual ? `${(p.price / 52).toFixed(2)} ${p.currencyCode}` : p.priceString;
            return {
              identifier: isAnnual ? '$rc_annual' : '$rc_weekly',
              productIdentifier: p.identifier,
              title: p.title,
              priceString: p.priceString,
              pricePerWeekEquivalent: weeklyEq,
              hasThreeDayFreeTrial: isAnnual,
              rcPackage: null,
            };
          });
        }
      } catch {
        // Mağaza ürünleri henüz senkronize ediliyorsa gösterge etiketlerini sun
      }
    }

    return locale === 'tr'
      ? [
          {
            identifier: '$rc_annual',
            productIdentifier: IOS_ANNUAL_ID,
            title: 'Yıllık Tam Protokol',
            priceString: '₺999,99 / yıl',
            pricePerWeekEquivalent: '₺19,23 / hafta',
            hasThreeDayFreeTrial: true,
            rcPackage: null,
          },
          {
            identifier: '$rc_weekly',
            productIdentifier: IOS_WEEKLY_ID,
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
            productIdentifier: IOS_ANNUAL_ID,
            title: 'Annual Full Protocol',
            priceString: '$29.99 / year',
            pricePerWeekEquivalent: '$0.58 / week',
            hasThreeDayFreeTrial: true,
            rcPackage: null,
          },
          {
            identifier: '$rc_weekly',
            productIdentifier: IOS_WEEKLY_ID,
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
        const { customerInfo } = await Purchases.purchasePackage({ aPackage: option.rcPackage });
        const state = await this.persistRevenueCatInfo(customerInfo);
        return { success: state.isActive, cancelled: false };
      } catch (err: unknown) {
        const purchaseErr = err as { userCancelled?: boolean; message?: string };
        if (purchaseErr?.userCancelled) return { success: false, cancelled: true };
        return { success: false, cancelled: false, errorMessage: purchaseErr?.message ?? 'PURCHASE_FAILED' };
      }
    }

    if (this.mode === 'NATIVE_STOREKIT') {
      try {
        const tx = await NativePurchases.purchaseProduct({
          productIdentifier: option.productIdentifier,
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
          await Preferences.set({ key: CACHE_KEY_ENTITLEMENT, value: JSON.stringify(state) });
          return { success: true, cancelled: false };
        }
        return { success: false, cancelled: false, errorMessage: 'TRANSACTION_UNVERIFIED' };
      } catch (err: unknown) {
        const skErr = err as { message?: string };
        const msg = skErr?.message ?? 'STOREKIT_ERROR';
        const isCancelled = msg.toLowerCase().includes('cancel');
        return { success: false, cancelled: isCancelled, errorMessage: isCancelled ? undefined : msg };
      }
    }

    // Üretim (PROD) derlemesinde yerel platformlarda bypass kesinlikle kapalıdır;
    // yalnızca masaüstü web geliştirme (!import.meta.env.PROD && web) ortamında çalışır.
    if (!import.meta.env.PROD && Capacitor.getPlatform() === 'web') {
      const devState: CachedEntitlementState = {
        isActive: true,
        expirationDateIso: new Date(Date.now() + 86400000).toISOString(),
        lastVerifiedEpochMs: Date.now(),
        source: 'WEB_DEV_ONLY',
      };
      await Preferences.set({ key: CACHE_KEY_ENTITLEMENT, value: JSON.stringify(devState) });
      return { success: true, cancelled: false };
    }

    return { success: false, cancelled: false, errorMessage: 'STORE_UNAVAILABLE' };
  }

  public async restorePurchases(): Promise<{ restored: boolean; errorMessage?: string }> {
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

  private async persistRevenueCatInfo(customerInfo: CustomerInfo): Promise<CachedEntitlementState> {
    const activeEntitlement = customerInfo.entitlements.active[ENTITLEMENT_ID];
    const state: CachedEntitlementState = {
      isActive: Boolean(activeEntitlement),
      expirationDateIso: activeEntitlement?.expirationDate ?? null,
      lastVerifiedEpochMs: Date.now(),
      source: 'REVENUECAT_LIVE',
    };
    await Preferences.set({ key: CACHE_KEY_ENTITLEMENT, value: JSON.stringify(state) });
    return state;
  }

  private async readCachedEntitlement(): Promise<CachedEntitlementState> {
    const { value } = await Preferences.get({ key: CACHE_KEY_ENTITLEMENT });
    if (!value) {
      return { isActive: false, expirationDateIso: null, lastVerifiedEpochMs: 0, source: 'OFFLINE_GRACE_CACHE' };
    }
    try {
      const parsed = JSON.parse(value) as CachedEntitlementState;
      if (parsed.source === 'WEB_DEV_ONLY') {
        if (!import.meta.env.PROD && Capacitor.getPlatform() === 'web') return parsed;
        return { isActive: false, expirationDateIso: null, lastVerifiedEpochMs: 0, source: 'OFFLINE_GRACE_CACHE' };
      }
      const now = Date.now();
      const notExpiredByDate =
        !parsed.expirationDateIso || new Date(parsed.expirationDateIso).getTime() + OFFLINE_GRACE_MS > now;
      const withinWindow = now - parsed.lastVerifiedEpochMs <= 7 * 24 * 60 * 60 * 1000;
      if (parsed.isActive && notExpiredByDate && withinWindow) {
        return {
          isActive: true,
          expirationDateIso: parsed.expirationDateIso,
          lastVerifiedEpochMs: parsed.lastVerifiedEpochMs,
          source: 'OFFLINE_GRACE_CACHE',
        };
      }
    } catch {
      // Bozuk önbellek temizlenir
    }
    return { isActive: false, expirationDateIso: null, lastVerifiedEpochMs: 0, source: 'OFFLINE_GRACE_CACHE' };
  }
}

export const billingService = new BillingService();
```

---

## 4. EKSİKSİZ TÜRKÇE VE İNGİLİZCE PAYWALL METİNLERİ VE YASAL ALT BİLGİLER

### 4.1 Türkçe (`tr`) Paywall Metin Paketi
- **Üst Başlık:** `KRONOMETRİK VERİ SENTEZİNİZ TAMAMLANDI`
- **Alt Açıklama:** `Ham tepki süreniz ve otopilot hata kaydınız doğrulandı. Donanımdan bağımsız Bilişsel Bütünlük Raporunuzu ve 21 günlük kişisel protokolünüzü etkinleştirin.`
- **3 Günlük Ücretsiz Deneme Zaman Çizelgesi (`$rc_annual` seçiliyken görünür):**
  1. **Bugün — Anında Tam Erişim (`0 TL`):** 0–100 Bilişsel Bütünlük Raporu, Ex-Gaussian $\tau$ & EZ-Diffusion haritası ve 1. Gün protokolü açılır.
  2. **2. Gün — Şeffaf Deneme Hatırlatıcısı:** Deneme sürenizin bitimine 24 saat kala yerel bildirimle haber verilir.
  3. **3. Gün Sonu — Yıllık Abonelik Başlangıcı:** İptal etmediğiniz takdirde yıllık plan devreye girer; App Store veya Google Play ayarlarından tek dokunuşla istediğiniz an iptal edebilirsiniz.
- **Birincil CTA Butonu (`$rc_annual` seçiliyken):** `3 Gün Ücretsiz Denemeyi Başlat`
- **Birincil CTA Butonu (`$rc_weekly` seçiliyken):** `Haftalık Protokolü Başlat`
- **Yasal Alt Bilgi ve Zorunlu Canlı Bağlantılar:**
  > Deneme süresi sonunda seçilen plan mağaza hesabınız üzerinden otomatik yenilenir. Mevcut dönem bitiminden en az 24 saat önce Apple App Store veya Google Play abonelik ayarlarından iptal edilmediği sürece yenileme devam eder. ATENTIA tıbbi tanı koymaz.
  - Bağlantılar: `[Satın Alımları Geri Yükle]` · `[Kullanım Koşulları (EULA)]` · `[Gizlilik Politikası]`

### 4.2 İngilizce (`en`) Paywall Metin Paketi
- **Headline:** `YOUR CHRONOMETRIC SYNTHESIS IS READY`
- **Subheadline:** `Your raw reaction latency and autopilot error log have been verified. Unlock your hardware-independent Cognitive Integrity Report and personalized 21-day protocol.`
- **3-Day Free Trial Timeline (visible when `$rc_annual` is selected):**
  1. **Today — Instant Full Access (`$0.00`):** Unlock your 0–100 Cognitive Integrity Report, Ex-Gaussian $\tau$ & EZ-Diffusion breakdown, and Day 1 protocol.
  2. **Day 2 — Transparent Trial Reminder:** Receive a local device notification 24 hours before your trial ends.
  3. **End of Day 3 — Annual Plan Begins:** Unless canceled beforehand, your annual subscription starts automatically; cancel anytime in one tap via App Store or Google Play settings.
- **Primary CTA (`$rc_annual` selected):** `Start 3-Day Free Trial`
- **Primary CTA (`$rc_weekly` selected):** `Start Weekly Protocol`
- **Legal Footer & Mandatory Live Links:**
  > After the free trial, the selected subscription automatically renews through your store account unless canceled at least 24 hours before the end of the current billing period in your Apple App Store or Google Play subscription settings. ATENTIA does not provide medical diagnosis.
  - Links: `[Restore Purchases]` · `[Terms of Use (EULA)]` · `[Privacy Policy]`
