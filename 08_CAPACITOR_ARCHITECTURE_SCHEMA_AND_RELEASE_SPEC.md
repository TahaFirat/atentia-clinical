# `08_CAPACITOR_ARCHITECTURE_SCHEMA_AND_RELEASE_SPEC.md`
## ATENTIA — Capacitor Proje Mimarisi, `Dexie.js` Yerel Veritabanı Şeması, Bildirim Motoru ve Çift Mağaza (`.ipa` & `.aab`) Yayın Spesifikasyonu

---

## 1. TAM PROJE KLASÖR VE DOSYA AĞACI

Kodlama ajanı projeyi aşağıdaki eksiksiz modüler dosya mimarisiyle oluşturur:

```text
atentia-clinical/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── tailwind.config.ts
├── capacitor.config.ts
├── index.html
├── .env.example
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── styles/
│   │   ├── tokens.css                    # Açık Klinik (#F7F7F5) & Gece (#0A0A0A) CSS değişkenleri
│   │   └── chronometry.css               # WebView touch-action ve rubber-band kilitleri
│   ├── types/
│   │   ├── battery.ts                    # RawTrialRecord, ProspectiveMemoryResult
│   │   ├── scoring.ts                    # ExGaussianResult, EzDiffusionResult, CompositeReport
│   │   └── protocol.ts                   # ProtocolDayRecord, ExerciseSessionRecord
│   ├── i18n/
│   │   ├── I18nProvider.tsx              # Cihaz dili algılama + anlık TR/EN değiştirme
│   │   ├── protocolCatalog.ts            # 21 günün TR ve EN tam görev kataloğu
│   │   └── locales/
│   │       ├── tr.ts                     # %100 eksiksiz Türkçe sözlük
│   │       └── en.ts                     # %100 eksiksiz İngilizce sözlük (aynı tip şeması)
│   ├── db/
│   │   └── database.ts                   # Dexie.js IndexedDB tabloları + wipeAllUserData()
│   ├── engine/
│   │   ├── ChronometryCanvasRunner.ts    # rAF VSync + pointerdown alt-milisaniye motoru
│   │   ├── math/
│   │   │   ├── exGaussian.ts             # Momentler yöntemi + WPR (P85-P15) yedeklemesi
│   │   │   ├── ezDiffusion.ts            # Wagenmakers 2007 + tam Edge-Correction
│   │   │   ├── psychometrics.ts          # 6 soruluk ölçek alt eksen hesaplayıcısı
│   │   │   ├── telemetry.ts              # VRR, UCW (960/Pickups), NEM denklemleri
│   │   │   └── compositeIndex.ts         # Yaş normları, Z-skor, 0-100 CII ve Jacobson-Truax RCI
│   │   └── __tests__/
│   │       └── mathEngine.test.ts        # Vitest matematik ve sınır durum birim testleri
│   ├── battery/
│   │   ├── sequenceGenerators.ts         # SART (%88/%12), PVT-B ISI, Task-Switch dizileri
│   │   ├── SartCanvas.tsx
│   │   ├── PvtCanvas.tsx
│   │   └── TaskSwitchCanvas.tsx
│   ├── exercises/
│   │   ├── QuietEyePlayer.tsx            # Egzersiz 1: Foveal Sabitleme (Vickers, 1996)
│   │   ├── AntiSaccadePlayer.tsx         # Egzersiz 2: Anti-Saccade (Munoz & Everling, 2004)
│   │   ├── SpatialTwoBackPlayer.tsx      # Egzersiz 3: Spatial 2-Back (Jaeggi et al., 2008)
│   │   └── ResonanceBreathingPlayer.tsx  # Egzersiz 4: 4-2-6 Solunum + Haptik (Lehrer, 2000)
│   ├── telemetry/
│   │   ├── visionOcrClient.ts            # İstemci JPEG sıkıştırma + Supabase Edge çağrısı
│   │   └── manualValidator.ts            # %100 çevrimdışı manuel telemetri doğrulayıcısı
│   ├── services/
│   │   ├── billingService.ts             # @revenuecat/purchases-capacitor + 72s önbellek
│   │   ├── notificationScheduler.ts      # @capacitor/local-notifications 3'lü özet + RCI
│   │   ├── hapticsService.ts             # Aktif test kilidi korumalı @capacitor/haptics
│   │   └── labSlipExporter.ts            # 1080x1920px HTML5 Canvas PNG + @capacitor/share
│   └── screens/
│       ├── WelcomeScreen.tsx             # Ekran 1
│       ├── PostureAndIntentionScreen.tsx # Ekran 2
│       ├── SartActiveScreen.tsx          # Ekran 3
│       ├── PvtActiveScreen.tsx           # Ekran 4
│       ├── TaskSwitchActiveScreen.tsx    # Ekran 5
│       ├── ProspectiveMemoryGateScreen.tsx # Ekran 6
│       ├── PsychometricScaleScreen.tsx   # Ekran 7
│       ├── TelemetryInputScreen.tsx      # Ekran 8
│       ├── TransparencyPaywallScreen.tsx # Ekran 9
│       ├── IntegrityReportScreen.tsx     # Ekran 10
│       ├── ProtocolDashboardScreen.tsx   # Ekran 11 (Protokol, Egzersiz, RCI SVG Grafik, Ayarlar)
│       └── modals/
│           ├── MethodologyModal.tsx      # 17 hakemli makale ve yasal feragatname
│           └── OsFrictionGuideModal.tsx  # iOS Kestirmeler / Android Rutinler rehberi
├── supabase/
│   └── functions/
│       └── parse-screen-telemetry/
│           └── index.ts                  # Sıfır disk kayıtlı Gemini Flash Vision OCR proxy
├── ios/
│   └── App/
│       └── App/
│           ├── Info.plist
│           ├── PrivacyInfo.xcprivacy     # Apple zorunlu Required Reason API bildirimi
│           ├── en.lproj/InfoPlist.strings
│           └── tr.lproj/InfoPlist.strings
└── android/
    ├── variables.gradle                  # minSdk 24, compileSdk 36, targetSdk 36 (35+ uyumlu)
    └── app/src/main/AndroidManifest.xml
```

---

## 2. `DEXIE.JS` (`INDEXEDDB`) YEREL VERİTABANI ŞEMASI VE KVKK/GDPR VERİ SİLME AKIŞI

[Dexie.js resmi mimarisi](https://dexie.org/docs) kullanılarak tüm kullanıcı verileri %100 cihaz içinde saklanır (`src/db/database.ts`):

```typescript
import Dexie, { type Table } from 'dexie';
import { Preferences } from '@capacitor/preferences';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { RawTrialRecord } from '../types/battery';
import type { AssessmentSessionRecord, UserProfileRecord, TelemetryLogRecord } from '../types/scoring';
import type { ProtocolDayRecord, ExerciseSessionRecord } from '../types/protocol';

export class AtentiaDatabase extends Dexie {
  public userProfile!: Table<UserProfileRecord, string>;
  public assessmentSessions!: Table<AssessmentSessionRecord, string>;
  public rawTrials!: Table<RawTrialRecord, number>;
  public telemetryLogs!: Table<TelemetryLogRecord, string>;
  public protocolDays!: Table<ProtocolDayRecord, number>;
  public exerciseSessions!: Table<ExerciseSessionRecord, string>;

  public constructor() {
    super('AtentiaClinicalDB_v1');
    this.version(1).stores({
      userProfile: 'id, ageBracket, locale, theme, createdAtIso',
      assessmentSessions: 'sessionId, createdAtEpochMs, weekIndex, compositeCii, primaryWeakAxis',
      rawTrials: '++id, sessionId, [sessionId+module], isCalibration',
      telemetryLogs: 'id, sessionId, createdAtEpochMs, source',
      protocolDays: 'dayNumber, isCompleted, completedAtEpochMs, assignedExerciseType',
      exerciseSessions: 'id, dayNumber, exerciseType, completedAtEpochMs',
    });
  }
}

export const db = new AtentiaDatabase();

/**
 * KVKK Madde 7 & GDPR Madde 17 ("Unutulma / Silinme Hakkı") Tam Atomik İmha Fonksiyonu:
 * Tüm IndexedDB tablolarını, Capacitor Preferences anahtarlarını ve planlanmış yerel bildirimleri siler.
 */
export async function wipeAllUserData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.userProfile,
      db.assessmentSessions,
      db.rawTrials,
      db.telemetryLogs,
      db.protocolDays,
      db.exerciseSessions,
    ],
    async () => {
      await Promise.all([
        db.userProfile.clear(),
        db.assessmentSessions.clear(),
        db.rawTrials.clear(),
        db.telemetryLogs.clear(),
        db.protocolDays.clear(),
        db.exerciseSessions.clear(),
      ]);
    }
  );

  await Preferences.clear();

  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }
  } catch {
    // Web ortamında bildirim izni yoksa sessizce geç
  }
}
```

---

## 3. EKSİKSİZ `capacitor.config.ts` VE BİLDİRİM ZAMANLAMA MOTORU

### 3.1 `capacitor.config.ts`
```typescript
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ch.atentia.clinical',
  appName: 'ATENTIA',
  webDir: 'dist',
  bundledWebRuntime: false,
  backgroundColor: '#F7F7F5',
  ios: {
    contentInset: 'never',
    preferredContentMode: 'mobile',
    backgroundColor: '#F7F7F5',
    limitsNavigationsToAppBoundDomains: true,
  },
  android: {
    backgroundColor: '#F7F7F5',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: true,
      backgroundColor: '#F7F7F5',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#F7F7F5',
      overlaysWebView: false,
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_atentia_seal',
      iconColor: '#111111',
    },
  },
};

export default config;
```

### 3.2 [`@capacitor/local-notifications`](https://capacitorjs.com/docs/apis/local-notifications) Zamanlama Kuralları (`src/services/notificationScheduler.ts`)
Sunucu tabanlı Push Notification kullanılmaz (cihaz kimliği takibi sıfırdır). Tüm hatırlatıcılar cihaz üzerinde yerel olarak planlanır:
1. **Sabit Bildirim Kimlik (ID) Tahsisi:**
   - `ID 101, 102, 103`: [Fitz et al. (2019)](https://scholars.duke.edu/display/pub1402953) **3'lü Bildirim Gruplama Pencereleri** (`schedule: { on: { hour: 11, minute: 30 }, repeats: true, allowWhileIdle: false }`, `16:30`, `20:00`).
   - `ID 201`: **Günlük 90 Saniyelik Nöro-Okülomotor Egzersiz Hatırlatıcısı** (`schedule: { on: { hour: 9, minute: 30 }, repeats: true }`).
   - `ID 301`: **Pazar Günü Haftalık $RCI$ Yeniden Ölçüm Hatırlatıcısı** (`schedule: { on: { weekday: 1, hour: 10, minute: 30 }, repeats: true }` — Capacitor `Weekday` numaralandırmasında `1 = Pazar / Sunday`).
   - `ID 401`: **Yıllık Plan 3 Günlük Deneme Şeffaflık Hatırlatıcısı** (`schedule: { at: new Date(Date.now() + 48 * 3600 * 1000) }` — deneme bitiminden 24 saat önce tek seferlik).
2. **İzin İsteme Disiplini:** Bildirim izni uygulama ilk açıldığında **istenmez** (dönüşümü düşürmemek için); yalnızca kullanıcı 21 günlük protokole başlarken veya 3 günlük deneme hatırlatıcısını etkinleştirirken bağlamsal bir açıklamayla `LocalNotifications.requestPermissions()` çağrılır.

---

## 4. iOS (`APP STORE CONNECT / TESTFLIGHT`) PAKETLEME SPESİFİKASYONU

### 4.1 `Info.plist` ve Yerelleştirilmiş İzin Metinleri (`InfoPlist.strings`)
- **Sıfır ATT İzni:** Uygulama IDFA kullanmadığı ve üçüncü taraf takibi yapmadığı için `NSUserTrackingUsageDescription` **eklenmez** (Apple incelemesinde gereksiz ATT penceresi açmak red sebebidir).
- **Fotoğraf Seçici:** Yalnızca kullanıcı Ekran Süresi görüntüsü yüklemek isterse yerel seçici açılır; yine de güvenlik ağacı olarak `NSPhotoLibraryUsageDescription` çift dilli tanımlanır:
  - `ios/App/App/tr.lproj/InfoPlist.strings`:
    ```text
    "CFBundleDisplayName" = "ATENTIA";
    "NSPhotoLibraryUsageDescription" = "Ekran Süresi özet görüntünüzü cihaz üzerinde seçip yalnızca günlük kullanım istatistiklerinizi ayrıştırmak için kullanılır; görüntünüz hiçbir diske kaydedilmez.";
    ```
  - `ios/App/App/en.lproj/InfoPlist.strings`:
    ```text
    "CFBundleDisplayName" = "ATENTIA";
    "NSPhotoLibraryUsageDescription" = "Used solely to let you select your Screen Time summary screenshot for ephemeral telemetry parsing; your image is never stored on disk.";
    ```
- `ITSAppUsesNonExemptEncryption` = `<false/>` (Yalnızca standart işletim sistemi HTTPS/TLS şifrelemesi kullanıldığı için TestFlight ihracat uyumluluğu sorusunu otomatik geçer).

### 4.2 Zorunlu Apple Gizlilik Manifestosu (`ios/App/App/PrivacyInfo.xcprivacy`)
[Apple Privacy Manifest kuralları](https://developer.apple.com/documentation/bundleresources/adding-a-privacy-manifest-to-your-app-or-third-party-sdk) uyarınca Capacitor çekirdeğinin ve `@capacitor/preferences` / `@capacitor/filesystem` eklentilerinin kullandığı *Required Reason API* kategorileri eksiksiz beyan edilir:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>NSPrivacyTracking</key>
  <false/>
  <key>NSPrivacyTrackingDomains</key>
  <array/>
  <key>NSPrivacyCollectedDataTypes</key>
  <array>
    <dict>
      <key>NSPrivacyCollectedDataType</key>
      <string>NSPrivacyCollectedDataTypePurchaseHistory</string>
      <key>NSPrivacyCollectedDataTypeLinked</key>
      <false/>
      <key>NSPrivacyCollectedDataTypeTracking</key>
      <false/>
      <key>NSPrivacyCollectedDataTypePurposes</key>
      <array>
        <string>NSPrivacyCollectedDataTypePurposeAppFunctionality</string>
      </array>
    </dict>
  </array>
  <key>NSPrivacyAccessedAPITypes</key>
  <array>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>CA92.1</string>
      </array>
    </dict>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryFileTimestamp</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>C617.1</string>
      </array>
    </dict>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategorySystemBootTime</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>35F9.1</string>
      </array>
    </dict>
    <dict>
      <key>NSPrivacyAccessedAPIType</key>
      <string>NSPrivacyAccessedAPICategoryDiskSpace</string>
      <key>NSPrivacyAccessedAPITypeReasons</key>
      <array>
        <string>E174.1</string>
      </array>
    </dict>
  </array>
</dict>
</plist>
```

### 4.3 İkon, Splash ve Xcode `.ipa` Üretim Adımları
- **App Icon:** `1024×1024px`, sRGB, alfa kanalsız (şeffaflık yok) PNG; `#F7F7F5` zemin ortasında `#111111` İsviçre kare mühür (`[■]`) ve ince kronometri artı imleci.
- **Xcode Archive Komut Dizisi:**
  1. `npm run build && npx cap sync ios`
  2. Xcode içinde `ios/App/App.xcworkspace` açılır -> `Signing & Capabilities` altında Team seçilir ve **In-App Purchase** capability eklenir.
  3. `Product > Destination > Any iOS Device (arm64)` seçilir -> `Product > Archive` çalıştırılır -> `Distribute App > App Store Connect` ile `.ipa` yüklenir.

---

## 5. ANDROID (`GOOGLE PLAY CONSOLE`) PAKETLEME SPESİFİKASYONU

### 5.1 `android/variables.gradle` ([Google Play Target SDK 35+ / 36 Uyumluluğu](https://developer.android.com/google/play/requirements/target-sdk))
```groovy
ext {
    minSdkVersion = 24
    compileSdkVersion = 36
    targetSdkVersion = 36
    androidxActivityVersion = '1.9.3'
    androidxAppCompatVersion = '1.7.0'
    androidxCoordinatorLayoutVersion = '1.2.0'
    androidxCoreVersion = '1.15.0'
    androidxFragmentVersion = '1.8.5'
    coreSplashScreenVersion = '1.0.1'
    androidxWebkitVersion = '1.12.1'
    junitVersion = '4.13.2'
    androidxJunitVersion = '1.2.1'
    androidxEspressoCoreVersion = '3.6.1'
}
```

### 5.2 `android/app/src/main/AndroidManifest.xml` İzin Disiplini
Google Play incelemesinde yüksek riskli izin reddi yaşamamak için:
- `READ_MEDIA_IMAGES` veya `READ_EXTERNAL_STORAGE` **eklenmez** (`<input type="file" accept="image/*" />` Android System Photo Picker'ı izin gerektirmeden güvenli açar).
- `SCHEDULE_EXACT_ALARM` / `USE_EXACT_ALARM` **eklenmez** (çalar saat/takvim dışındaki uygulamalarda Google Play tarafından kısıtlanmıştır; standart `POST_NOTIFICATIONS` ile yerel bildirimler sorunsuz çalışır).

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="com.android.vending.BILLING" />

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:supportsRtl="true"
        android:theme="@style/AppTheme"
        android:usesCleartextTraffic="false">
        <activity
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode"
            android:exported="true"
            android:launchMode="singleTask"
            android:screenOrientation="portrait"
            android:name=".MainActivity"
            android:theme="@style/AppTheme.NoActionBarLaunch">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
```

### 5.3 Adaptive Icon ve İmzalı `.aab` Üretim Adımları
- **Adaptive Icon:** Arka plan katmanı düz `#F7F7F5`, ön plan katmanı `108×108dp` tuvalin merkezindeki güvenli `66×66dp` dairesi içinde kalan `#111111` vektör mühür (`ic_launcher_foreground.xml`) + Android 13+ Themed Icons için `monochrome` katmanı.
- **İmzalı Android App Bundle (`.aab`) Komut Dizisi:**
  ```bash
  npm run build
  npx cap sync android
  cd android
  ./gradlew clean bundleRelease
  # Çıktı: android/app/build/outputs/bundle/release/app-release.aab
  ```

---

## 6. SON KULLANICIYA HAZIRLIK DOĞRULAMA LİSTESİ (DEFINITION OF DONE)

| # | Doğrulama Maddesi | Kabul Kriteri (Sıfır Tolerans) |
| :--- | :--- | :--- |
| 1 | **Sıfır Derleme ve Tip Hatası** | `npx tsc --noEmit` ve `npx vite build` sıfır hata ve sıfır eksik tip ile tamamlanır. |
| 2 | **Alt-Milisaniye Canvas İzolasyonu** | SART, PVT-B ve Task-Switch esnasında React bileşen ağacında re-render sayısı `0`'dır; `t_onset` VSync ve `pointerdown` ile çalışır. |
| 3 | **Prospektif Bellek Kapısı** | 0. saniyede verilen kare mühür (`[■]`) talimatı 75. saniyede çeldirici alt buton karşısında doğru sınıflandırılır (`PASS_DIRECT`, `PASS_HESITANT`, `FAIL_DECOY`). |
| 4 | **Matematiksel Edge-Case Koruması** | $\gamma_1 \le 0.05$ iken WPR ($P_{85}-P_{15}$) yedeklemesi, $P_c = 1.0 / 0.5 / 0.0$ iken EZ-Diffusion düzeltmesi `NaN` veya `Infinity` üretmeden çalışır (`vitest` ile kanıtlı). |
| 5 | **6 Soruluk Ölçek Tamlığı** | Tüm 6 soru TR ve EN dillerinde tek ekranda tek soru akışıyla çalışır ve 4 alt eksene doğru ağırlıkla bağlanır. |
| 6 | **Çift Platform OCR + Manuel Giriş** | Hem iOS Ekran Süresi hem Android Dijital Denge için RAM-içi Edge Function kodu ve %100 çevrimdışı Manuel Telemetri doğrulayıcısı eksiksiz çalışır. |
| 7 | **Etik Paywall & RevenueCat** | Ham RT, SART hatası ve PM sonucu ücretsiz görünür; Yıllık (+3 gün deneme çizelgesi) ve Haftalık paketler, Restore Purchases ve 72s çevrimdışı önbellek çalışır. |
| 8 | **9:16 Klinik Fiş Paylaşımı** | `1080×1920px` Lab Slip PNG görüntüsü Canvas üzerinde hatasız çizilir ve `@capacitor/share` ile dışa aktarılır. |
| 9 | **21 Günlük Protokol & 4 Egzersiz** | 21 günün tamamı kişisel zayıf eksene göre ağırlıklandırılır; *Quiet Eye*, *Anti-Saccade*, *Spatial 2-Back* ve *4-2-6 Solunum* interaktif olarak çalışıp veritabanına kaydedilir. |
| 10 | **Haftalık $RCI$ Grafiği** | En az 2 ölçüm oturumu oluştuğunda Jacobson-Truax $RCI$ skoru ve saf SVG zaman serisi grafiği hatasız çizilir. |
| 11 | **Mağaza ve Gizlilik Uyumluluğu** | Sıfır tıbbi tanı iddiası, 17 hakemli makale bağlantılı Metodoloji ekranı, `PrivacyInfo.xcprivacy`, Target SDK 36 ve tek tıkla KVKK/GDPR yerel veri imhası tamdır. |
