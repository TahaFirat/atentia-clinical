# `13_IMPLEMENTATION_AND_VERIFICATION_PLAN.md`
## ATENTIA V6 — Titiz Kod Uygulama Planı, Test Matrisi ve App Store Connect Yayın Doğrulaması

---

## 1. DOSYA BAZLI DEĞİŞİKLİK HARİTASI

| Sıra | Dosya Yolu | Yapılacak Titiz Değişiklik |
| :--- | :--- | :--- |
| **1** | `src/types/scoring.ts` & `src/db/database.ts` | `UserProfileRecord` içerisine `onboardingCompleted?: boolean` eklenmesi; `wipeAllUserData()` sonrası temiz sıfırlama garantisi. |
| **2** | `src/protocol/userLifecycle.ts` *(Yeni)* | Eski (`isReturningUser`) ve yeni kullanıcıyı ayırt eden saf `resolveInitialAppRoute()` ve saat dilimine duyarlı selamlama (`getTimeOfDayGreeting`) fonksiyonlarının yazılması. |
| **3** | `src/protocol/__tests__/userLifecycle.test.ts` *(Yeni)* | Yeni kullanıcı, testi atlayan kullanıcı, testi bitiren dönen kullanıcı, aktif kalkanlı dönen kullanıcı ve veri sıfırlama senaryolarının tamamı için birim testler. |
| **4** | `src/App.tsx` | Açılışta `resolveInitialAppRoute()` ile dönen kullanıcıların doğrudan `PROTOCOL_DASHBOARD` (`Bugün` veya aktifse `Kalkan`) ekranına yönlendirilmesi; yeni kullanıcı için **"Testi Atla, Uygulamaya Geç"** (`handleSkipOnboardingToApp`) akışının bağlanması. |
| **5** | `src/screens/WelcomeScreen.tsx` | Kaydırma gerektirmeyen, tek bakışta anlaşılır yeni kullanıcı karşılama ekranı: net değer önerisi, hedef + yaş seçimi, **"75 sn Odak Testiyle Başla"** birincil CTA ve **"Şimdi Atla, Uygulamaya Geç"** ikincil CTA. |
| **6** | `src/screens/TelemetryInputScreen.tsx` | Tek dokunuşluk ekran süresi hazır seçimleri (`~2 sa`, `~4 sa`, `~6+ sa`) + isteğe bağlı açılır **"Detaylı Ayarla / Ekran Görüntüsü"** çekmecesi ile 2 saniyede geçilebilir sade tasarım. |
| **7** | `src/i18n/locales/tr.ts` & `src/i18n/locales/en.ts` | Ağır akademik terimlerin (*Psikofizik, CII, Medyan RT, Uyaran Sürtünmesi*) sade insan diline (*Odak Puanı, Tepki Hızı, Geçiş Hızı*) dönüştürülmesi; sıfır yasaklı kelime ve sıfır oyunlaştırma terimi korunması. |
| **8** | `src/focus/FocusShieldHub.tsx` | Dağınık 5 kartın sadeleştirilmesi: üstte kompakt 2'li odak özeti, izin tamamsa gizlenen kurulum uyarısı, **Tek Birleşik Kalkan Başlatma Kartı** (açılır uygulama seçici + süre + ses + Katı Mod + Başlat), aktif oturumda sakin tam odak görünümü ve tüm çalışma zamanı test sözleşmelerinin (`focusShieldHubRuntime.test.ts`) %100 korunması. |
| **9** | `src/screens/ProtocolDashboardScreen.tsx` | 5 sekmenin tamamının sadeleştirilmesi: `Bugün` sekmesinde kişisel selamlama + tek tıkla **"Sıradaki Egzersizi Başlat"** + açılır gün seçici; `Oyunlar` sekmesinde 16 egzersize özel farklı vektör ikonlar; `Gelişim` sekmesinde doğrudan 4 temel beceri çubuğu; `Profil` sekmesinde tüm emojilerin kaldırılıp vektör ikonlara geçilmesi. |
| **10** | `src/screens/IntegrityReportScreen.tsx` & `TransparencyPaywallScreen.tsx` | Karne ve Paywall metinlerinin sade insan diliyle (*Odak Puanı, Tepki Hızı, Geçiş Hızı*) hizalanması ve değer algısının güçlendirilmesi. |
| **11** | `README.md` | Proje mimari indeksinin yeni `10`–`13` dokümanlarıyla güncellenmesi. |

---

## 2. ZORUNLU DOĞRULAMA KONTROL LİSTESİ

1. **Statik Tip Kontrolü:** `npx tsc --noEmit` → `0` hata.
2. **Birim ve Entegrasyon Testleri:** `npx vitest run` → Mevcut `89` test + yeni `userLifecycle.test.ts` testlerinin tamamı (`95+` test) `%100 PASS`.
3. **Üretim Derlemesi & Capacitor Senkronizasyonu:** `npm run build` ve `npx cap sync` → `0` hata.
4. **Android Yerel Derleme & Test:** `cd android && .\gradlew.bat testDebugUnitTest assembleDebug` → `BUILD SUCCESSFUL`.
5. **Canlı Ekran Görüntüsü Denetimi (21 Görsel):** `capture_cdp_screenshots.py` ile tüm iPhone 6.7", iPad Pro 12.9" ve Paywall görsellerinin üretilip görsel olarak tek tek incelenmesi (taşma yok, jargon yok, tek bakışta netlik).
6. **Cloud Mac İmzalı `.ipa` (Build #10) & App Store Connect Gönderimi:**
   - Değişikliklerin GitHub'a aktarılması, Cloud Mac `Xcode 26` ile **Build #10** derlemesinin alınıp Apple sunucularında `VALID` olması,
   - Yeni sade V6 mağaza ekran görüntülerinin ve açıklamalarının yüklenip Build #10 + Yıllık ve Aylık aboneliklerin App Store Connect'te **`Waiting for Review`** durumuna alınması.
