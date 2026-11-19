# ATENTIA (`ch.atentia.clinical`)

**ATENTIA: Bilişsel Bütünlük / ATENTIA: Cognitive Integrity** — Kısa dikey video akışları ve bildirim bölünmeleri kaynaklı dikkat parçalanmasını uygulama açılır açılmaz **ilk 75 saniyede milisaniye hassasiyetinde nöro-motor testlerle ölçen**, donanım gecikmesinden arındırılmış **Bilişsel Bütünlük Raporu (0–100)** ve **21 Günlük Etkileşimli Nöro-Okülomotor Protokolü** sunan çapraz platform (`iOS` & `Android`) klinik ölçüm enstrümanı.

---

## Mimari ve Teknoloji Yığını

- **Çekirdek:** `React 19` + `Vite 6` + `TypeScript 5.8 (strict)` + `Tailwind CSS`
- **Kronometri Motoru:** React sanal DOM döngüsünden izole imperatif `HTML5 Canvas` (`desynchronized: true`, VSync `requestAnimationFrame` + çekirdek `pointerdown` `event.timeStamp` saat kalibrasyonu)
- **Matematiksel Psikoloji:** Ex-Gaussian ($\mu, \sigma, \tau$), Worst Performance Rule ($P_{85}-P_{15}$), Wagenmakers EZ-Diffusion ($v, a, T_{er}$ + tam sınır düzeltmesi), Jacobson-Truax Reliable Change Index ($RCI$)
- **Çevrimdışı Veritabanı:** `Dexie.js` (`IndexedDB`) + KVKK Madde 7 / GDPR Madde 17 atomik veri imhası (`wipeAllUserData()`)
- **Mobil Köprü:** `Capacitor 8` (`ios/` & `android/`, Android Target SDK 36, Apple `PrivacyInfo.xcprivacy`)
- **Abonelik Motoru:** `@revenuecat/purchases-capacitor` (StoreKit 2 + Google Play Billing + 72 saat çevrimdışı hak önbelleği + Web/Sandbox önizleme modu)
- **RAM-İçi Vision OCR:** `supabase/functions/parse-screen-telemetry` (`gemini-2.5-flash`, sıfır disk kaydı + %100 çevrimdışı Manuel Telemetri doğrulayıcısı)

---

## Geliştirme ve Doğrulama Komutları

```bash
# Bağımlılıkları yükle
npm install

# Katı TypeScript ve TR/EN Çeviri Şeması Denetimi
npx tsc --noEmit

# Matematiksel Psikofizik ve Dizi Üreticisi Birim Testleri
npx vitest run

# Üretim Derlemesi
npx vite build

# Capacitor iOS ve Android Senkronizasyonu
npx cap sync
```

## Mağaza Paketleme (`.ipa` & `.aab`)

### Apple App Store (`.ipa`)
1. `npm run build` ve `npx cap sync ios` komutlarını çalıştırın.
2. macOS üzerinde `ios/App/App.xcworkspace` dosyasını Xcode ile açın.
3. `Signing & Capabilities` altından geliştirici ekibinizi seçin ve **In-App Purchase** yeteneğini ekleyin.
4. `Product > Archive` ile `.ipa` paketini App Store Connect / TestFlight'a yükleyin.

### Google Play Store (`.aab`)
1. `npm run build` ve `npx cap sync android` komutlarını çalıştırın.
2. `cd android && ./gradlew clean bundleRelease` komutunu çalıştırın.
3. Üretilen `android/app/build/outputs/bundle/release/app-release.aab` dosyasını Google Play Console'a yükleyin.

---

## Tıbbi Olmayan Kullanım Bildirimi
ATENTIA tıbbi bir cihaz değildir; herhangi bir psikiyatrik, nörolojik veya gelişimsel durumu klinik olarak teşhis etmez, taramaz veya tedavi etmez.
