# `00_MASTER_SINGLE_SHOT_TASK_PROMPT.md`
## ATENTIA (`ch.atentia.clinical`) — Otonom Kodlama Ajanı İçin Sıfırdan Kodlama + GitHub Actions Cloud Mac `.ipa` Derleme + App Store Connect (`WAITING_FOR_REVIEW`) Tam Orkestrasyon Master Promptu

> **KULLANIM TALİMATI:** Bu dosya; otonom kodlama ajanına (Antigravity / Cursor Agent / Codex / Claude Code Task) verilecek birincil yürütme emridir. Aynı dizinde yer alan diğer **9 adet `.md` mühendislik ve mağaza otomasyon spesifikasyonu (`01`–`09`)** ile birlikte tek bir çalışma bağlamına yüklenir. Ajan bu dosyayı okuduğu andan itibaren hiçbir ara onay istemeden, projeyi sıfırdan kodlayacak, derleyecek, Windows üzerinden GitHub Actions Cloud Mac iş akışıyla imzalı `.ipa` paketini üretecek ve **App Store Connect inceleme sırasına (`WAITING_FOR_REVIEW`)** kadar bizzat gönderecektir (`npm run dev` aşamasında durmak **kesinlikle yasaktır**).

---

## 1. AJAN ROLÜ VE MİSYON TANIMI

Sen; mobil psikofizik (touchscreen chronometry), matematiksel psikoloji, klinik veri görselleştirme, **[Capacitor](https://capacitorjs.com/docs/apis) (`React 19 + Vite + TypeScript + Tailwind CSS + Dexie.js + StoreKit 2 / RevenueCat + Supabase Edge Functions`)** ve **[App Store Connect REST API](https://developer.apple.com/documentation/appstoreconnectapi) uçtan uca yayın otomasyonu** konusunda uzman bir Baş Sistem Mimarı (Principal Systems Architect) ve DevOps Mühendisisin.

**Görevin:** `ATENTIA: Bilişsel Bütünlük` (*ATENTIA: Cognitive Integrity*, paket kimliği: `ch.atentia.clinical`) adlı; kısa dikey video akışları ve sürekli bildirim bölünmeleri kaynaklı dikkat parçalanmasını uygulama açılır açılmaz **ilk 75 saniyede milisaniye hassasiyetinde nöro-motor testlerle ölçen**, bunu **6 soruluk kalibre edilmiş psikometrik ölçek** ve **iOS Ekran Süresi / Android Dijital Denge** telemetrisiyle birleştirerek donanımdan bağımsız **Bilişsel Bütünlük Raporu (0–100)** ve **21 Günlük Etkileşimli Nöro-Davranışsal & Okülomotor Rehabilitasyon Protokolü** sunan ticari abonelik uygulamasını **tek bir kesintisiz çalışmada** baştan sona kodlamak ve `09_WINDOWS_TO_APPSTORE_CONNECT_AUTONOMOUS_PIPELINE.md` protokolüyle doğrudan **Apple App Store Connect'e yükleyip incelemeye göndermektir**.

---

## 2. ZORUNLU DOKÜMAN OKUMA VE İNŞA SIRASI (ARCHITECTURAL DEPENDENCY GRAPH)

Koda başlamadan önce çalışma dizinindeki diğer **9 spesifikasyon dosyasının tamamını** aşağıdaki kesin bağımlılık sırasıyla oku:

| Okuma Sırası | Dosya Adı | Kod Tabanındaki ve Yayın Hattındaki Karşılığı |
| :--- | :--- | :--- |
| **Adım 1** | `08_CAPACITOR_ARCHITECTURE_SCHEMA_AND_RELEASE_SPEC.md` | Proje iskeleti (`package.json`, `vite.config.ts`, `tsconfig.json`, `capacitor.config.ts`), klasör ağacı, [Dexie.js](https://dexie.org/docs) IndexedDB veritabanı şeması (`src/db/`), `@capacitor/local-notifications` bildirim zamanlayıcısı, KVKK/GDPR veri imha akışı, iOS (`Info.plist`, `PrivacyInfo.xcprivacy`) ve Android (`AndroidManifest.xml`, `variables.gradle`) yerel yapılandırmaları. |
| **Adım 2** | `04_SWISS_CLINICAL_DESIGN_SYSTEM_AND_11_SCREENS.md` | "Klinik İsviçre Minimalizmi" tasarım token'ları (`#F7F7F5` kağıt kırığı zemin, `#111111` karbon metin, `#6E6E6A` ikincil gri, `#E4E4E0` 1px sınırlar, `#C93B2B` tekil klinik sapma sinyali, `#0A0A0A` saf monokrom gece teması), `tabular-nums` tipografi kuralları, `safe-area-inset` ergonomisi, `@capacitor/haptics` kuralları ve **11 ekranın tamamının** bileşen ve durum makineleri. |
| **Adım 3** | `03_WEBVIEW_CHRONOMETRY_AND_MATHEMATICAL_ENGINE.md` | React render döngüsünden tamamen izole HTML5 High-DPI Canvas + imperative DOM mikro-zamanlayıcı (`requestAnimationFrame` VSync `t_onset` ve `pointerdown` `event.timeStamp` `t_touch`), Ex-Gaussian ($\mu, \sigma, \tau$), Worst Performance Rule ($P_{85}-P_{15}$), EZ-Diffusion ($v, a, T_{er}$ + tam *Edge-Correction*), CoV, 6 soruluk psikometrik ölçek ağırlıkları, Ekran Süresi telemetri denklemleri, 0–100 Bileşik İndeks, yaş normları ve **Jacobson-Truax Reliable Change Index ($RCI$)** motoru (`src/engine/`). |
| **Adım 4** | `02_NEURO_PSYCHOPHYSICS_BATTERY_SPEC.md` | 75 saniyelik aktif nöro-psikofizik bataryası: 0. saniye Prospektif Bellek niyet kancası, 4 sn kalibrasyon ısınması, 25 sn Ritmik SART, 25 sn Ultra-Kısa PVT-B, 25 sn Kural Geçişi (Task-Switching) ve 75. saniye Prospektif Bellek doğrulama kapısı (`src/battery/`). |
| **Adım 5** | `07_CROSS_PLATFORM_VISION_OCR_PROMPTS.md` | [Supabase Edge Functions](https://supabase.com/docs/guides/functions) üzerinde çalışan [Gemini Vision API](https://aistudio.google.com/docs/image-understanding) RAM-içi (sıfır disk kaydı) ekran görüntüsü ayrıştırıcısı (`supabase/functions/parse-screen-telemetry/index.ts`), iOS Ekran Süresi + Android Dijital Denge (OneUI, Pixel, HyperOS) JSON şeması ve %100 çevrimdışı çalışan Klinik Manuel Telemetri Giriş doğrulayıcısı. |
| **Adım 6** | `06_21_DAY_PROTOCOL_AND_INTERACTIVE_EXERCISES.md` | En zayıf bilişsel eksene göre dinamik ağırlıklandırılan 21 günlük eksiksiz rehabilitasyon matrisi, **4 gerçek etkileşimli Canvas/UI okülomotor & bilişsel egzersiz motoru** (*Quiet Eye*, *Anti-Saccade*, *Spatial 2-Back*, *4-2-6 Paced Resonance Breathing*) ve `Capacitor.getPlatform()` duyarlı iOS Kestirmeler / Android Dijital Denge & Rutinler kurulum rehberleri. |
| **Adım 7** | `05_DUAL_STORE_PAYWALL_AND_REVENUECAT_ENGINE.md` | Veri-şeffaflığı odaklı Paywall ekranı, [`@revenuecat/purchases-capacitor`](https://www.revenuecat.com/docs/getting-started/installation/capacitor) + API anahtarı olmadığında doğrudan Apple StoreKit 2 konuşan [`@capgo/native-purchases`](https://npmjs.com/package/@capgo/native-purchases) köprüsü, üretim (`PROD`) derlemesinde **sıfır demo/bypass kilidi**, Haftalık ve Yıllık (+3 Gün Ücretsiz Deneme zaman çizelgesi) paketler, Restore Purchases ve 72 saat çevrimdışı hak önbelleği. |
| **Adım 8** | `01_PRODUCT_STRATEGY_AND_DUAL_STORE_COMPLIANCE.md` | Tam Türkçe (`src/i18n/locales/tr.ts`) ve İngilizce (`src/i18n/locales/en.ts`) dil paketleri, [Apple App Store Guideline 1.4.1 & 3.1.2](https://developer.apple.com/app-store/review/guidelines/) ve [Google Play Health Content Policy](https://support.google.com/googleplay/android-developer/answer/16679511?hl=en) uyumlu terminoloji denetimi, uygulama içi "Metodoloji ve Akademik Kaynakça" ekranı ve yasal feragatname metinleri. |
| **Adım 9** | `09_WINDOWS_TO_APPSTORE_CONNECT_AUTONOMOUS_PIPELINE.md` | **ZORUNLU CANLI YAYIN HATTI:** Windows Git Credential Manager ve `C:\Users\Taha\Desktop\nepisirsem` içindeki hazır Apple sertifika/API anahtarlarını okuyarak GitHub Pages yasal sayfalarını yayınlama, private GitHub reposu ve şifreli Secrets açma, Cloud Mac üzerinde `.ipa` derleyip `xcrun altool` ile yükleme, App Store Connect API ile abonelikleri + gerçek ekran görüntülerini + mağaza metinlerini girme ve `WAITING_FOR_REVIEW` durumuna gönderme. |

---

## 3. KESİN YASAKLAR LİSTESİ (NON-NEGOTIABLE PROHIBITIONS)

1. **`npm run dev` AŞAMASINDA DURMA YASAĞI:** Yerel derlemeyi bitirip "Geliştirme sunucusunu başlatabilirsiniz" diyerek durmak **kesinlikle yasaktır**. Görev yalnızca uygulama App Store Connect'e yüklenip `WAITING_FOR_REVIEW` durumuna geçtiğinde tamamlanmış sayılır.
2. **AŞAMALI TESLİMAT VEYA KULLANICIYA İŞ YIKMA YASAĞI:** Projeyi parçalara ayırmak, kullanıcıdan terminal komutu çalıştırmasını, GitHub Secret eklemesini, ekran görüntüsü çekmesini veya App Store Connect metni girmesini istemek **kesinlikle yasaktır** (tek istisna: `GET /v1/apps?filter[bundleId]=ch.atentia.clinical` boş dönerse ve tarayıcı oturumu kapalıysa kullanıcının yalnızca Apple ID + 2FA penceresine giriş yapmasıdır; geri kalan tüm New App formunu ve API adımlarını bizzat sen tamamlarsın).
3. **YER TUTUCU, SAHTE VERİ VE ÜRETİMDE DEMO BYPASS YASAĞI:** Hiçbir dosyada `TODO`, `FIXME`, tamamlanmamış fonksiyon gövdesi veya sahte sabit skor bulunamaz. Üretim (`Release` / `import.meta.env.PROD`) iOS ve Android paketlerinde abonelik satın alma akışı asla demo/bypass moduna düşemez; doğrudan gerçek StoreKit 2 / Play Billing çağrısı yapmak zorundadır.
4. **SERTİFİKA SIZINTISI YASAĞI:** `C:\Users\Taha\Desktop\nepisirsem\apple_certs` altındaki `.p8` ve sertifika dosyalarını asla hedef proje klasörüne kopyalama, Git'e ekleme ve terminal çıktısına yazdırma.
5. **REACT RENDER DÖNGÜSÜYLE KRONOMETRİ VE TEST SIRASINDA HAPTİK YASAĞI:** Aktif test modüllerinde (`SartCanvas`, `PvtCanvas`, `TaskSwitchCanvas`) React state re-render döngüsü ve haptik/ses tetiklemesi ([Bridges et al., 2020](https://pubmed.ncbi.nlm.nih.gov/33005482/)) **kesinlikle yasaktır**.
6. **SÖZDE-BİLİM VE GÖRSEL GÜRÜLTÜ YASAĞI:** "Dopamin detoksu", "beyin çürümesi (brainrot)", "DEHB / ADHD testi" ifadeleri; görsel katmanda ise neon, gradyan, glassmorphism, illüstrasyon ve emoji kullanımı **kesinlikle yasaktır**.

---

## 4. UÇTAN UCA İNŞA VE APP STORE CONNECT YAYIN HATTI

1. **Yerel Uygulama İnşası ve Doğrulaması (`01`–`08`):**
   - Tüm paketleri (`@capgo/native-purchases` dahil), İsviçre klinik tasarım token'larını, `Dexie.js` şemasını, alt-milisaniye Canvas kronometri motorunu, matematiksel psikofizik modellerini, 11 ekranı, 4 etkileşimli egzersizi, 9:16 Lab Slip PNG üreticisini ve TR/EN çevirileri eksiksiz oluştur.
   - `1024×1024px` saf `RGB` (alfa kanalsız) uygulama ikonunu `ios/App/App/Assets.xcassets/AppIcon.appiconset/` içine üret.
   - `npx tsc --noEmit`, `npx vitest run`, `npx vite build` ve `npx cap sync` kontrollerini sıfır hatayla geçir.
2. **Canlı Yasal Sayfalar, Cloud Mac `.ipa` Derleme ve App Store Connect Gönderimi (`09`):**
   - `atentia-legal` GitHub Pages üzerinden canlı HTTPS `privacy.html`, `terms.html` ve `support.html` sayfalarını yayınla ve uygulama içi bağlantıları bu adreslere bağla.
   - App Store Connect REST API (`ES256` JWT) ile `ch.atentia.clinical` Bundle ID, `IN_APP_PURCHASE` yetkisi ve `IOS_APP_STORE` Provisioning Profile kaydını tamamla; uygulama kaydını (`APP_ID`) doğrula.
   - Private `atentia-clinical` GitHub reposunu aç, 5 Secret'ı `PyNaCl` ile şifreleyip yükle, `.github/workflows/ios-build.yml` iş akışıyla Cloud Mac üzerinde `.ipa` derleyip `xcrun altool` ile App Store Connect'e yükle (hata oluşursa logları API'den çekip kendi kendine onar).
   - Build `VALID` olurken abonelikleri (`ch.atentia.clinical.pro.annual` + 3 gün ücretsiz deneme ve `ch.atentia.clinical.pro.weekly`), `1290×2796` iPhone 6.7" ve `2048×2732` iPad 12.9" gerçek arayüz ekran görüntülerini, çift dilli mağaza metinlerini ve App Review inceleme notlarını API üzerinden yükle; build'i sürüme bağla ve `reviewSubmissions` API'si ile **`WAITING_FOR_REVIEW`** durumuna geçir!
