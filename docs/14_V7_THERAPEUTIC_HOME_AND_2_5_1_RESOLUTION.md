# Atentia V7 — Apple Guideline 2.5.1 Çözümü, Terapötik `Ana Sayfa` Mimarisi ve 20 Bilişsel Modül

## 1. Apple App Review Guideline `2.5.1` (Screen Time / Family Controls) Kök Neden ve Çözüm

### Tespit Edilen Kök Neden (`Build #10` — `cfeadfa9-5cc8-462b-af1e-8a77be0c8fbf`)
App Store Connect REST API (`/v1/builds/{id}?include=buildBundles`) üzerinden yapılan ikili paket denetiminde:
1. `App.app/App` ve 3 Screen Time uzantısında (`DeviceActivityMonitorExtension`, `ShieldConfigurationExtension`, `ShieldActionExtension`) `com.apple.developer.family-controls: "true"` ve `group.ch.atentia.clinical` yeteneklerinin mevcut olduğu doğrulandı.
2. Ancak Xcode 26 derlemesinde `IPHONEOS_DEPLOYMENT_TARGET = 15.0` ve varsayılan hedef bayrakları nedeniyle Apple'ın paketi `"isIosBuildMacAppStoreCompatible": true`, `"computedMinMacOsVersion": "12.0"` ve `"computedMinVisionOsVersion": "1.0"` olarak işaretlediği saptandı.
3. `.individual` `AuthorizationCenter.shared.requestAuthorization(for: .individual)` API'si **iOS 16.0+** gerektirir ve iOS Screen Time (`FamilyControls`, `ManagedSettings`, `DeviceActivity`) çerçeveleri macOS ("Designed for iPad") / visionOS hedeflerinde otomatik statik tarayıcı tarafından `2.5.1` uyarısına yol açar.

### Uygulanan Kalıcı Çözüm (`Build #11`)
- **`ios/App/App.xcodeproj/project.pbxproj`:** Proje ve tüm 4 hedefin (`App` + 3 `.appex`) Debug/Release yapılandırmalarında:
  - `IPHONEOS_DEPLOYMENT_TARGET = 16.0;`
  - `SUPPORTS_MACCATALYST = NO;`
  - `SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD = NO;`
  - `SUPPORTS_XR_DESIGNED_FOR_IPHONE_IPAD = NO;`
- **4 Adet `IOS_APP_STORE` Provisioning Profile Yenilendi:**
  - `ATENTIA_AppStore_Dist` (`NU45FH8747`), `ATENTIA_DeviceActivityMonitor_Dist` (`SH6QNQ297L`), `ATENTIA_ShieldConfiguration_Dist` (`6HR88SFY97`), `ATENTIA_ShieldAction_Dist` (`3FHR4WQQ6S`) — tamamında `com.apple.developer.family-controls = true` doğrulandı.
- **`.github/workflows/ios-build.yml` CI Doğrulama Kapısı:**
  - Adım 5: Mevcut profillerin plist içeriğinde `com.apple.developer.family-controls` anahtarını denetler; eksikse silip yeniden üretir.
  - Adım 6: Üretilen `.ipa` arşivini açarak hem `Payload/App.app` hem de 3 `PlugIns/*.appex` üzerinde `codesign -d --entitlements :-` kontrolü yapar; yetenek eksikse yüklemeyi durdurur.
- **App Review Notları:** `Request ID: FBLK3FC9G9` ve 4 ikili paketin `com.apple.developer.family-controls = true` imzası inceleme ekibine açıkça referanslandı.

---

## 2. Dijital Terapötik Rakip Analizi (`/browser` Canlı İnceleme)

Canlı tarayıcı araştırmasında incelenen referans platformlar:
- **EndeavorRx (`endeavorrx.com`):** Kişiselleştirilmiş adaptif zorluk kademesi ve seans bazlı reçete yapısı.
- **Elevate (`themindcompany.com/apps/elevate`):** Her egzersizin günlük hayattaki somut karşılığını (*real-world benefit*) tek cümleyle açıklama.
- **Lumosity (`lumosity.com`):** Çok eksenli bilişsel kütüphane (`Dikkat, Hafıza, Hız, Çeviklik, Odak & Nefes`) ve başlangıç kalibrasyonu.
- **Headspace (`headspace.com`):** Uygulama açılışında sakin bir **`Ana Sayfa` (`Home`)**, anlık zihin durumu kontrolü (*Dağınık / Yorgun / Dengeli*) ve adım adım rehberli akış.

---

## 3. Tipografi, Görsel Hiyerarşi ve Yeni `Ana Sayfa` Mimarisi

1. **Kendi Kendine Barındırılan Değişken Tipografi (`100% Offline WOFF2`):**
   - `@fontsource-variable/plus-jakarta-sans` (`--font-sans`, optik karakter aralığı ve tam Türkçe `latin-ext` desteği).
   - `@fontsource-variable/jetbrains-mono` (`--font-mono`, `tabular-nums` milisaniye ve skor göstergeleri).
2. **5 Sekmeli Yeni Alt Navigasyon Dizilimi:**
   - **1. `Ana Sayfa` (`Home`)** · **2. `Kalkan` (`Shield`)** · **3. `Terapi` (`Games`)** · **4. `Gelişim` (`Stats`)** · **5. `Profil` (`Profile`)**.
3. **Yapılandırılmış `Ana Sayfa` Deneyimi:**
   - Üst marka başlığı + `Gün X / 21` göstergesi.
   - Kişisel karşılama + **Anlık Zihin Durumu Seçici (`Dağınık` / `Yorgun` / `Dengeli`)** — günlük 3 aşamalı terapi reçetesini anında uyarlar.
   - **3 Aşamalı Rehberli Terapi Seansı:** `1. Aşama · Odak Kalibrasyonu` → `2. Aşama · Bilişsel Güçlendirme` → `3. Aşama · Zihinsel Esneklik` zincirleme seans akışı.
   - **3 Fazlı 21 Günlük Yol Haritası:** `Faz 1 (Gün 1–7): Dürtü Freni` · `Faz 2 (Gün 8–14): Derin Odak` · `Faz 3 (Gün 15–21): Özerklik`.

---

## 4. 20 Bilişsel Terapi Modülü (`6 Dikkat + 4 Hafıza + 4 Hız + 4 Çeviklik + 2 Odak & Nefes`)

Mevcut 16 modüle eklenen 4 yeni klinik protokol (`src/games/ClinicalTherapyGames.tsx`):
1. **`N_BACK_STREAM` (`Akış Hafızası · N-Geri`):** Sürekli çalışma belleği güncelleme akışı (*Jaeggi et al., 2008*).
2. **`VISUAL_SEARCH` (`Klinik Hedef Taraması`):** Yoğun çeldiriciler arasında yönelim hedefi ayıklama (*Treisman & Gelade, 1980*).
3. **`PATTERN_MATRIX` (`Mantık Matrisi`):** 3×3 çok boyutlu görsel kural çıkarımı (*Carpenter, Just & Shell, 1990*).
4. **`RHYTHM_PACER` (`Nöro-Ritim Senkronu`):** İçsel zamanlama ve kesintisiz uyanıklık kalibrasyonu (*Merchant & Honing, 2014*).
