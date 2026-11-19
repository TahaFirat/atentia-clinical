# `09_WINDOWS_TO_APPSTORE_CONNECT_AUTONOMOUS_PIPELINE.md`
## ATENTIA (`ch.atentia.clinical`) — Windows Üzerinden Sıfır Kullanıcı Müdahalesiyle GitHub Actions Cloud Mac `.ipa` Derleme ve App Store Connect Tam Otomasyon Görev Emirnamesi

> **DOĞRUDAN KODLAMA AJANINA KESİN EMİRDİR:**
> Yerel geliştirme ortamında (`C:\Users\Taha\Desktop\brain`) derlemesi tamamlanmış olan **ATENTIA (`ch.atentia.clinical`)** projesini `npm run dev` aşamasında bırakmak **yasaktır**. Kullanıcı senden hiçbir terminal komutu çalıştırmasını, sertifika dönüştürmesini, GitHub Secret girmesini, ekran görüntüsü çekmesini veya App Store Connect metni yapıştırmasını **istememektedir**.
> Bu dokümandaki 8 adımı Windows üzerinde kendi başına icra ederek uygulamayı **Apple App Store Connect inceleme sırasına (`WAITING_FOR_REVIEW`)** kadar bizzat ulaştıracaksın.

---

## 1. MEVCUT HAZIR APPLE & GITHUB KİMLİK KAYNAKLARI (KULLANICIYA SORMA, DOĞRUDAN OKU)

Bilgisayarda daha önce yayına alınmış referans projede tüm Apple geliştirici kimlikleri ve Windows Git kimlik bilgileri hazırdır. Kullanıcıdan hiçbir anahtar veya şifre istemeden bu kaynakları doğrudan oku:

1. **Hedef Proje Dizini:** `C:\Users\Taha\Desktop\brain` (`ch.atentia.clinical`)
2. **GitHub OAuth Token (`TahaFirat` hesabı — Windows Git Credential Manager):**
   `gh` CLI kurulu olmasına gerek yoktur. PowerShell üzerinden mevcut geçerli OAuth token ve kullanıcı adını doğrudan çek:
   ```powershell
   $credInput = "protocol=https`nhost=github.com`n"
   $credOut = $credInput | git credential fill
   $githubToken = ($credOut | Select-String "^password=(.+)$").Matches[0].Groups[1].Value.Trim()
   $githubUser  = ($credOut | Select-String "^username=(.+)$").Matches[0].Groups[1].Value.Trim()
   ```
   *(PowerShell komut zincirlerinde `&&` yerine her zaman `;` veya ayrı satır kullan.)*
3. **Apple Developer & [App Store Connect API](https://developer.apple.com/documentation/appstoreconnectapi) Kimlikleri (`C:\Users\Taha\Desktop\nepisirsem`):**
   - **Ön Okuma Zorunluluğu:** İşleme başlamadan önce `C:\Users\Taha\Desktop\nepisirsem\.github\workflows\ios-build.yml` dosyasını okuyarak çalışan sertifika, keychain ve `P12_PASSWORD` yapısını doğrula.
   - **Apple Team ID:** `U3YT2CXH58`
   - **App Store Connect Key ID (`APP_STORE_CONNECT_KEY_ID`):** `N7XD86ZSMH`
   - **App Store Connect Issuer ID (`APP_STORE_CONNECT_ISSUER_ID`):** `c4346abc-087b-4e87-a020-6737592faa26`
   - **Distribution Certificate Şifresi (`P12_PASSWORD`):** `C:\Users\Taha\Desktop\nepisirsem\.github\workflows\ios-build.yml` içinden oku.
   - **Base64 P12 Sertifikası (`BUILD_CERTIFICATE_BASE64`):** `C:\Users\Taha\Desktop\nepisirsem\apple_certs\certificate_base64.txt` dosyasından oku.
   - **App Store Connect `.p8` Özel Anahtarı (`APP_STORE_CONNECT_API_KEY`):** `C:\Users\Taha\Desktop\nepisirsem\apple_certs\AuthKey_N7XD86ZSMH.p8` dosyasından oku.

> **KESİN GÜVENLİK KURALI:** `apple_certs` klasörünü, `.p8` dosyasını, `.p12` dosyasını veya şifreleri **asla `C:\Users\Taha\Desktop\brain` içine kopyalama, terminale açık metin olarak yazdırma ve Git'e commit etme!** Yalnızca bellek (RAM) içinde okuyup `PyNaCl` (`SealedBox`) ile şifreleyerek GitHub Actions Secrets API'sine yükle.

---

## 2. ADIM 0 — ÜRETİM ÖNCESİ 3 KRİTİK APP REVIEW KALKANI (`C:\Users\Taha\Desktop\brain`)

Kodu GitHub'a göndermeden önce [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) ret sebeplerini sıfırlamak için hedef projede şu 3 üretim yamasını uygula:

### 2.1 Üretim (`Release`) Derlemesinde Sıfır Demo/Bypass Kilidi ve Doğrudan StoreKit 2 Köprüsü
Apple inceleme ekibi iPad/iPhone üzerinde satın alma butonuna bastığında gerçek StoreKit 2 ödeme penceresi açılmazsa veya abonelik ücretsiz demo modunda açılırsa uygulama **Guideline 2.1 / 3.1.1** maddesinden anında reddedilir:
1. `C:\Users\Taha\Desktop\brain\package.json` içindeki `@capacitor/core` ana sürümünü kontrol et ve doğrudan Apple StoreKit 2 ile konuşan [`@capgo/native-purchases`](https://npmjs.com/package/@capgo/native-purchases) paketini kur (`npm install @capgo/native-purchases`) ardından `npx cap sync ios` çalıştır.
2. `src/services/billingService.ts` dosyasını güncelle:
   - `Capacitor.getPlatform() === 'ios'` olduğunda ve `VITE_REVENUECAT_IOS_KEY` tanımlı değilse, `NativePurchases` (`@capgo/native-purchases`) üzerinden doğrudan Apple StoreKit 2 API'sini çağır:
     - Ürün sorgulama: `NativePurchases.getProducts({ productIdentifiers: ['ch.atentia.clinical.pro.annual', 'ch.atentia.clinical.pro.weekly'], productType: PURCHASE_TYPE.SUBS })`
     - Satın alma: `NativePurchases.purchaseProduct({ productIdentifier: option.productIdentifier, productType: PURCHASE_TYPE.SUBS, quantity: 1 })`
     - Geri yükleme (`Restore Purchases`): `NativePurchases.restorePurchases()` ve aktif abonelik kontrolü `NativePurchases.getPurchases({ productType: PURCHASE_TYPE.SUBS })`
   - **KESİN KURAL:** `import.meta.env.PROD && Capacitor.getPlatform() !== 'web'` koşulunda `WEB_SANDBOX_PREVIEW` (ücretsiz demo kilit açma) yolunu **tamamen devre dışı bırak**. Üretim `.ipa` paketinde yalnızca gerçek StoreKit 2 işlemi (`transactionId` doğrulanmış) veya `restorePurchases` sonucu `isActive: true` döndürebilir.

### 2.2 `1024×1024px` Alfa Kanalsız (`RGB`) İsviçre Klinik Uygulama İkonu Üretimi
Apple `altool`, Capacitor varsayılan mavi ikonunu veya alfa kanalı (`RGBA`) içeren ikonları reddeder. Python (`Pillow`) ile `C:\Users\Taha\Desktop\brain\ios\App\App\Assets.xcassets\AppIcon.appiconset\` içindeki `AppIcon-512@2x.png` (`1024×1024px`) dosyasını `Image.new("RGB", (1024, 1024), "#F7F7F5")` (sıfır şeffaflık, saf `RGB` kanalı) olarak üret:
- `#F7F7F5` klinik kağıt zemin, içerde `96px` payla `6px` kalınlığında `#111111` çerçeve, merkezde `360×360px` keskin `#111111` kare mühür, sağ üst kadranında `48×48px` `#C93B2B` klinik sinyal noktası ve alt kısımda minimalist kronometri cetvel çizgileri. `Contents.json` dosyasının `1024x1024` `ios-marketing` girdisini doğruladığından emin ol.

### 2.3 Canlı HTTPS Gizlilik Politikası, Kullanım Koşulları (EULA) ve Destek Sayfalarının Otomatik Yayını
App Store Connect hem `privacyPolicyUrl` hem `supportUrl` için çalışan gerçek HTTPS adresi zorunlu tutar; ayrıca **Guideline 3.1.2(c)** abonelik ekranında tıklanabilir Gizlilik Politikası ve EULA bağlantısı şart koşar:
1. GitHub REST API (`POST https://api.github.com/user/repos`) ile `atentia-legal` adında **public** bir dokümantasyon reposu aç (varsa mevcut olanı kullan) ve `main` dalına 3 statik İsviçre klinik tasarımlı HTML sayfası yükle:
   - `privacy.html`: ATENTIA TR + EN Gizlilik Politikası (%100 yerel `IndexedDB` depolama, sıfır reklam/takip, RAM-içi geçici OCR işleme, KVKK/GDPR silme hakkı).
   - `terms.html`: ATENTIA TR + EN Kullanım Koşulları ve Otomatik Yenilenen Abonelik Sözleşmesi (Apple Standard EULA uyumlu, tıbbi cihaz olmama feragatnamesi dahil).
   - `support.html`: ATENTIA Teknik Destek ve İletişim sayfası (`Taha FIRAT`, `tahafirat3365@gmail.com`, Sıkça Sorulan Sorular ve Abonelik İptal/Geri Yükleme rehberi).
2. `POST https://api.github.com/repos/{githubUser}/atentia-legal/pages` (`{"source":{"branch":"main","path":"/"}}`) ile GitHub Pages'i aktif et ve `https://{githubUser}.github.io/atentia-legal/privacy.html`, `terms.html`, `support.html` adreslerinin `HTTP 200` döndüğünü doğrula.
3. `C:\Users\Taha\Desktop\brain\src\screens\TransparencyPaywallScreen.tsx` ve Ayarlar ekranındaki `Privacy Policy` ile `Terms of Use (EULA)` butonlarını bu canlı HTTPS URL'lerine bağla, ardından `npm run build` ve `npx cap sync ios` çalıştır.

---

## 3. ADIM 1 — BUNDLE ID (`ch.atentia.clinical`), `IN_APP_PURCHASE` YETKİSİ VE PROVISIONING PROFILE KAYDI

[Creating API Keys for App Store Connect API](https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api) standardına göre Python (`PyJWT` + `cryptography`, algoritma: `ES256`, başlık: `{"alg": "ES256", "kid": "N7XD86ZSMH", "typ": "JWT"}`, gövde: `{"iss": "c4346abc-087b-4e87-a020-6737592faa26", "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"}`) ile JWT üretip aşağıdaki API çağrılarını sırasıyla çalıştır:

1. **Bundle ID Kontrolü ve Kaydı:**
   - `GET https://api.appstoreconnect.apple.com/v1/bundleIds?filter[identifier]=ch.atentia.clinical`
   - Kayıt yoksa `POST https://api.appstoreconnect.apple.com/v1/bundleIds`:
     ```json
     {
       "data": {
         "type": "bundleIds",
         "attributes": {
           "identifier": "ch.atentia.clinical",
           "name": "ATENTIA Cognitive Integrity",
           "platform": "IOS"
         }
       }
     }
     ```
   - Dönen `BUNDLE_ID_RESOURCE_ID` değerini sakla.
2. **`IN_APP_PURCHASE` Yetkisini Aktif Etme:**
   - `POST https://api.appstoreconnect.apple.com/v1/bundleIdCapabilities`:
     ```json
     {
       "data": {
         "type": "bundleIdCapabilities",
         "attributes": { "capabilityType": "IN_APP_PURCHASE", "settings": [] },
         "relationships": {
           "bundleId": { "data": { "type": "bundleIds", "id": "<BUNDLE_ID_RESOURCE_ID>" } }
         }
       }
     }
     ```
   - (`409 Conflict` dönerse zaten aktiftir, devam et.)
   - Ayrıca `ios/App/App/App.entitlements` dosyasının mevcut olduğunu ve Xcode projesinde tanımlandığını kontrol et (StoreKit 2 için `In-App Purchase` capability uyumu).
3. **Dağıtım Sertifikası ve `IOS_APP_STORE` Provisioning Profile Üretimi:**
   - `GET https://api.appstoreconnect.apple.com/v1/certificates?filter[certificateType]=IOS_DISTRIBUTION,DISTRIBUTION` ile `U3YT2CXH58` takımındaki aktif dağıtım sertifikasının `CERT_ID` değerini al.
   - `GET https://api.appstoreconnect.apple.com/v1/profiles?filter[name]=ATENTIA_AppStore_Dist` kontrol et; yoksa veya geçersizse (` profileState != "ACTIVE"`) `POST https://api.appstoreconnect.apple.com/v1/profiles` ile `profileType: "IOS_APP_STORE"`, `bundleId: <BUNDLE_ID_RESOURCE_ID>` ve `certificates: [<CERT_ID>]` bağlayarak yeni profil oluştur.

---

## 4. ADIM 2 — APP STORE CONNECT UYGULAMA KAYDI (`Apps -> + New App`) KONTROLÜ

Apple güvenlik politikası gereği `POST /v1/apps` uç noktasını REST API'de açmaz. Bu nedenle `.ipa` derlemesini başlatmadan **önce** uygulama kaydını kontrol et:

1. `GET https://api.appstoreconnect.apple.com/v1/apps?filter[bundleId]=ch.atentia.clinical` isteği at.
2. Eğer `data` dizisi dolu dönerse `APP_ID` değerini al ve doğrudan **Adım 3**'e geç.
3. Eğer `data` dizisi boş (`[]`) dönerse:
   - Tarayıcı aracınla (`browser`) `https://appstoreconnect.apple.com/apps` adresini aç.
   - Oturum açık değilse kullanıcının yalnızca Apple ID + 2FA girişini tamamlamasını bekle; giriş tamamlandığı anda **+ (New App)** penceresini bizzat sen açıp şu değerlerle doldur ve **Create** butonuna tıkla:
     - **Platforms:** `iOS`
     - **Name:** `ATENTIA: Bilişsel Bütünlük` (isim çakışması uyarısı verirse `ATENTIA: Cognitive Lab` veya `ATENTIA Clinical`)
     - **Primary Language:** `Turkish (Türkçe)`
     - **Bundle ID:** `ch.atentia.clinical`
     - **SKU:** `ATENTIA-CH-2026`
     - **User Access:** `Full Access`
   - Oluşturma sonrası tekrar `GET /v1/apps?filter[bundleId]=ch.atentia.clinical` çağırarak `APP_ID` değerini doğrula.

---

## 5. ADIM 3 — GITHUB PRIVATE REPO, ŞİFRELİ SECRETS VE CLOUD MAC `.ipa` YÜKLEME İŞ AKIŞI

### 5.1 Private Repo ve 5 GitHub Secret'ın Otomatik Şifrelenip Yüklenmesi
1. `POST https://api.github.com/user/repos` ile `{"name": "atentia-clinical", "private": true, "auto_init": false}` reposunu oluştur (`422` dönerse mevcut repoyu kullan).
2. `GET https://api.github.com/repos/{githubUser}/atentia-clinical/actions/secrets/public-key` ile `key_id` ve `key` değerlerini al.
3. Bellekteki 5 sırrı (`BUILD_CERTIFICATE_BASE64`, `P12_PASSWORD`, `APP_STORE_CONNECT_API_KEY`, `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID`) Python `PyNaCl` (`public.SealedBox(public.PublicKey(key, encoding.Base64Encoder))`) ile şifreleyip `PUT https://api.github.com/repos/{githubUser}/atentia-clinical/actions/secrets/{SECRET_NAME}` üzerinden yükle.

### 5.2 `.github/workflows/ios-build.yml` Üretimi (Capacitor SPM & CocoaPods Çift Uyumlu)
`C:\Users\Taha\Desktop\brain\.github\workflows\ios-build.yml` dosyasını oluştur (`C:\Users\Taha\Desktop\nepisirsem\.github\workflows\ios-build.yml` içindeki çalışan imzalama mantığını temel alarak aşağıdaki Capacitor adımlarını eksiksiz içer):

1. `runs-on: macos-15` (veya `macos-latest`), tetikleyiciler: `push: branches: [main]` ve `workflow_dispatch:`.
2. **Web & Capacitor Senkronizasyonu:**
   - `actions/setup-node@v4` (`node-version: '22'`)
   - `npm ci`
   - `npm run build`
   - `npx cap sync ios`
   - Eğer `ios/App/Podfile` varsa (`CocoaPods` modu): `Podfile` sonuna Pod hedeflerinde manuel imzalama çakışmasını önleyen `post_install` bloğunu ekle (`config.build_settings['CODE_SIGNING_ALLOWED'] = 'NO'`) ve `cd ios/App && pod install` çalıştır (`XCODE_TARGET_FLAG="-workspace ios/App/App.xcworkspace"`). Eğer `ios/App/CapApp-SPM/Package.swift` varsa ([Capacitor SPM modu](https://capacitorjs.com/docs/ios/spm)): `XCODE_TARGET_FLAG="-project ios/App/App.xcodeproj"` kullan ve `xcodebuild -resolvePackageDependencies` çalıştır.
3. **Otomatik Build Numarası Artırımı (`Redundant Binary Upload` Koruması):**
   - `/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString 1.0.0" ios/App/App/Info.plist`
   - `/usr/libexec/PlistBuddy -c "Set :CFBundleVersion ${{ github.run_number }}" ios/App/App/Info.plist`
4. **Geçici Keychain, P12 Sertifika ve Canlı Provisioning Profile Kurulumu:**
   - Geçici `build.keychain` oluştur, kilidini aç, varsayılan keychain listesine ekle, `BUILD_CERTIFICATE_BASE64` içeriğini çözüp `P12_PASSWORD` ile içe aktar ve `security set-key-partition-list` uygula.
   - Runner üzerinde Python ile App Store Connect API'den `ATENTIA_AppStore_Dist` profilinin güncel `profileContent` (Base64 `.mobileprovision`) verisini indir, `~/Library/MobileDevice/Provisioning Profiles/${PROFILE_UUID}.mobileprovision` konumuna kaydet.
5. **Xcode Archive, Export `.ipa` ve [altool ile Yükleme](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/):**
   - `App` hedefi için `CODE_SIGN_STYLE=Manual`, `DEVELOPMENT_TEAM=U3YT2CXH58`, `CODE_SIGN_IDENTITY="Apple Distribution"`, `PROVISIONING_PROFILE_SPECIFIER="$PROFILE_NAME"` ile `xcodebuild $XCODE_TARGET_FLAG -scheme App -configuration Release -sdk iphoneos -destination 'generic/platform=iOS' -archivePath $RUNNER_TEMP/App.xcarchive archive` çalıştır.
   - `ExportOptions.plist` (`method: app-store-connect`, `teamID: U3YT2CXH58`, `signingStyle: manual`, `uploadSymbols: true`, `provisioningProfiles: { "ch.atentia.clinical": "$PROFILE_NAME" }`) oluştur ve `xcodebuild -exportArchive -archivePath $RUNNER_TEMP/App.xcarchive -exportOptionsPlist $RUNNER_TEMP/ExportOptions.plist -exportPath $RUNNER_TEMP/export` çalıştır.
   - `~/.appstoreconnect/private_keys/AuthKey_${APP_STORE_CONNECT_KEY_ID}.p8` dosyasını yaz ve yükle:
     ```bash
     xcrun altool --upload-app \
       --type ios \
       --file "$RUNNER_TEMP/export/"*.ipa \
       --apiKey "$APP_STORE_CONNECT_KEY_ID" \
       --apiIssuer "$APP_STORE_CONNECT_ISSUER_ID"
     ```

### 5.3 Git Push ve Otonom Hata Onarım Döngüsü
- `C:\Users\Taha\Desktop\brain` içinde `git init`, `git branch -M main`, `git add .`, `git commit -m "chore: production release and ios cloud build pipeline"` ve `git remote add origin https://github.com/{githubUser}/atentia-clinical.git` ardından `git push -u origin main` çalıştır.
- `GET https://api.github.com/repos/{githubUser}/atentia-clinical/actions/runs` uç noktasını `status == "completed"` olana dek her `20` saniyede bir izle.
- **Kendi Kendini Onarma Kuralı:** Eğer `conclusion != "success"` dönerse kullanıcıya sorma; `GET /repos/{owner}/{repo}/actions/jobs/{job_id}/logs` ile hata satırını oku, kodu/workflow'u düzelt, yeni commit atıp tekrar push et ve `conclusion == "success"` olana kadar döngüyü sürdür!

---

## 6. ADIM 4 — ABONELİK GRUBU VE İKİ OTOMATİK YENİLENEN ABONELİĞİN API İLE KURULUMU

[Creating Auto-Renewable Subscription Groups](https://developer.apple.com/documentation/appstoreconnectapi/creating-auto-renewable-subscription-groups) ve [Create an Introductory Offer](https://developer.apple.com/documentation/appstoreconnectapi/post-v1-subscriptionintroductoryoffers) uç noktalarıyla `APP_ID` altında abonelikleri `READY_TO_SUBMIT` durumuna getir:

1. **Abonelik Grubu (`subscriptionGroups`):**
   - `POST /v1/subscriptionGroups` (`referenceName: "ATENTIA Cognitive Integrity Pro"`, `app: APP_ID`).
   - `POST /v1/subscriptionGroupLocalizations` ile `tr` (`name: "ATENTIA Bilişsel Bütünlük Pro"`) ve `en-US` (`name: "ATENTIA Cognitive Integrity Pro"`) yerelleştirmelerini ekle.
2. **İki Abonelik Ürünü (`subscriptions`):**
   - **Yıllık Plan:** `productId: "ch.atentia.clinical.pro.annual"`, `name: "Annual Full Protocol"`, `subscriptionPeriod: "ONE_YEAR"`, `groupLevel: 1`, `reviewNote: "Grants full access to the 0-100 Cognitive Integrity Report, Ex-Gaussian and EZ-Diffusion analytics, 21-day personalized rehabilitation protocol, 4 interactive oculomotor exercises, and weekly RCI tracking."`
   - **Haftalık Plan:** `productId: "ch.atentia.clinical.pro.weekly"`, `name: "Weekly Flexible Access"`, `subscriptionPeriod: "ONE_WEEK"`, `groupLevel: 2`, aynı açıklayıcı `reviewNote`.
3. **Yerelleştirme, Fiyat Noktası, 3 Günlük Ücretsiz Deneme ve İnceleme Ekran Görüntüsü:**
   - Her iki abonelik için `POST /v1/subscriptionLocalizations` (`tr` ve `en-US` ad + açıklama) ekle.
   - `POST /v1/subscriptionAvailabilities` (`availableInNewTerritories: true`, tüm aktif ülkeler) tanımla.
   - `GET /v1/subscriptions/{SUB_ID}/pricePoints?filter[territory]=USA&limit=200` üzerinden Yıllık için `~$29.99`, Haftalık için `~$4.99` fiyat noktasını bulup (`include=equalizations` ile diğer ülke eşdeğer fiyatlarını çekerek veya baz fiyat atayarak) `POST /v1/subscriptionPrices` ile kaydet.
   - Yıllık abonelik (`ch.atentia.clinical.pro.annual`) için `POST /v1/subscriptionIntroductoryOffers` (`duration: "THREE_DAYS"`, `offerMode: "FREE_TRIAL"`, `numberOfPeriods: 1`) tanımla.
   - Her iki aboneliğin `MISSING_METADATA` durumundan `READY_TO_SUBMIT` durumuna geçmesi için Paywall ekranının `1290×2796px` PNG görüntüsünü `POST /v1/subscriptionAppStoreReviewScreenshots` -> `PUT uploadOperations` -> `PATCH uploaded: true` ile yükle!

---

## 7. ADIM 5 — GERÇEK ARAYÜZ EKRAN GÖRÜNTÜLERİNİN ÜRETİMİ VE APP STORE CONNECT'E YÜKLENMESİ

Kullanıcıdan ekran görüntüsü isteme. `C:\Users\Taha\Desktop\brain` içinde yerel üretim sunucusunu (`npx vite preview --port 4173`) arka planda başlat ve Playwright / Headless Tarayıcı + Python `Pillow` (`RGB`, sıfır alfa kanalı!) ile hem `tr` hem `en-US` dillerinde **gerçek çalışan uygulama arayüzünden** 5'er adet ekran görüntüsü üret:

- **Zorunlu Boyut Setleri ([App Screenshot Sets API](https://developer.apple.com/documentation/appstoreconnectapi/get-v1-appcustomproductpagelocalizations-_id_-appscreenshotsets?changes=_2)):**
  1. `APP_IPHONE_67`: Tam `1290 × 2796 px` (`430 × 932` viewport, `deviceScaleFactor: 3`)
  2. `APP_IPAD_PRO_3GEN_129`: Tam `2048 × 2732 px` (`1024 × 1366` viewport, `deviceScaleFactor: 2`)
- **Çekilecek 5 Gerçek Uygulama Sahnesi:**
  1. `01_welcome_lab.png`: Klinik Karşılama & 75 Saniye Milisaniye Laboratuvar Ekranı
  2. `02_active_sart_switch.png`: Aktif Ritmik SART / Kural Geçişi Kronometri Ekranı
  3. `03_integrity_report.png`: 0–100 Bilişsel Bütünlük Raporu (`Ex-Gaussian Tau`, `EZ-Diffusion`, 4 Eksen Barları)
  4. `04_protocol_exercise.png`: 21 Günlük Kişisel Protokol & Etkileşimli Anti-Sakkad Antrenman Ekranı
  5. `05_rci_chart.png`: Haftalık Jacobson-Truax `RCI` İstatistiksel Gelişim Grafiği
- **Yükleme Akışı:** Her dil (`tr`, `en-US`) ve her ekran tipi için `POST /v1/appScreenshotSets` -> `POST /v1/appScreenshots` (`fileName`, `fileSize`) -> dönen `uploadOperations` adreslerine binary `PUT` -> MD5 sağlama toplamı ile `PATCH /v1/appScreenshots/{ID}` (`{"data":{"type":"appScreenshots","id":"<ID>","attributes":{"uploaded":true,"sourceFileChecksum":"<MD5_HEX>"}}}`).

---

## 8. ADIM 6 — MAĞAZA METİNLERİ, BUILD BAĞLAMA, İNCELEME NOTLARI VE `WAITING_FOR_REVIEW` GÖNDERİMİ

1. **Build İşlenmesini Bekle ve Bağla:**
   - `GET https://api.appstoreconnect.apple.com/v1/builds?filter[app]={APP_ID}&sort=-uploadedDate&limit=3` uç noktasını `processingState == "VALID"` olana kadar her `30` saniyede bir kontrol et.
   - `PATCH /v1/builds/{BUILD_ID}` ile `usesNonExemptEncryption: false` değerini doğrula.
   - `GET /v1/apps/{APP_ID}/appStoreVersions?filter[appStoreState]=PREPARE_FOR_SUBMISSION` ile `VERSION_ID` değerini al ve `PATCH /v1/appStoreVersions/{VERSION_ID}/relationships/build` ile `BUILD_ID`'yi sürüme bağla (`HTTP 204`).
2. **Çift Dilli (`tr` & `en-US`) Mağaza Metinleri ve Gizlilik/Kategori ([Modify an App Info](https://developer.apple.com/documentation/appstoreconnectapi/patch-v1-appinfos-_id_)):**
   - `01_PRODUCT_STRATEGY_AND_DUAL_STORE_COMPLIANCE.md` içindeki birebir `tr` ve `en-US` Başlık, Alt Başlık (`Milisaniye Dikkat Laboratuvarı` / `Millisecond Attention Lab`), Uzun Açıklama, Tanıtım Metni, `99` karakterlik Anahtar Kelimeler, canlı `privacyPolicyUrl`, `supportUrl` ve `marketingUrl` adreslerini `appInfoLocalizations` ve `appStoreVersionLocalizations` uç noktalarına `PATCH` / `POST` et.
   - `PATCH /v1/appInfos/{APP_INFO_ID}` ile Birincil Kategoriyi `HEALTH_AND_FITNESS`, İkincil Kategoriyi `PRODUCTIVITY` olarak ata.
   - `PATCH /v1/ageRatingDeclarations/{AGE_RATING_ID}` ile tüm şiddet/kumar/yetişkin/tıbbi tedavi alanlarını `NONE` / `false` (`4+` yaş sınırı uyumlu) olarak güncelle.
3. **App Review İletişim Bilgileri ve Guideline 1.4.1 / 3.1.2 / 4.3 Savunma Notu (`appStoreReviewDetails`):**
   - `POST` (veya mevcutsa `PATCH`) `/v1/appStoreReviewDetails`:
     - `contactFirstName`: `"Taha"`
     - `contactLastName`: `"FIRAT"`
     - `contactEmail`: `"tahafirat3365@gmail.com"`
     - `contactPhone`: `"+905444266440"`
     - `demoAccountRequired`: `false`
     - `notes`:
       ```text
       ATENTIA Review Notes for Apple App Review:
       1. No Login Required: The entire 75-second millisecond touch-chronometry battery (Rhythmic SART, Brief PVT-B, Task-Switching, and 75s Prospective Memory seal test) runs immediately upon launch with zero account creation.
       2. Guideline 1.4.1 Compliance (Scientific Citations & Non-Medical Scope): ATENTIA is strictly a non-medical cognitive self-monitoring and digital wellbeing conditioning tool. It makes zero diagnostic or medical claims. Tap "Methodology & 17 Peer-Reviewed Citations" directly on the Welcome Screen, Report Screen, or Settings to inspect all 17 clickable peer-reviewed scientific references (Robertson et al., 1997; Basner et al., 2011; Monsell, 2003; Chiossi et al., CHI 2023; Wagenmakers et al., 2007; Jacobson & Truax, 1991) alongside explicit medical disclaimers.
       3. Guideline 3.1.2 Compliance (Native StoreKit 2 Subscriptions): Auto-renewable subscriptions (Annual with 3-day free trial and Weekly) use native Apple StoreKit 2. Restore Purchases, live Terms of Use (EULA), and live Privacy Policy links are directly accessible on the Paywall and Settings screens.
       4. Guideline 4.2 / 4.3 Originality: Built from scratch with a custom sub-millisecond VSync HTML5 Canvas chronometry engine, 4 interactive oculomotor exercises (Quiet Eye, Anti-Saccade, Spatial 2-Back, 4-2-6 Resonance Breathing), and 100% on-device IndexedDB privacy.
       ```
4. **Apple İnceleme Sırasına Kesin Gönderim ([Review Submissions API](https://developer.apple.com/documentation/appstoreconnectapi/get-v1-apps-_id_-reviewsubmissions)):**
   - İncelemeye hazır aboneliklerin sürüme eklendiğini kontrol et, ardından:
     1. `POST https://api.appstoreconnect.apple.com/v1/reviewSubmissions` (`platform: "IOS"`, `app: APP_ID`) -> `SUBMISSION_ID` al.
     2. `POST https://api.appstoreconnect.apple.com/v1/reviewSubmissionItems` (`reviewSubmission: SUBMISSION_ID`, `appStoreVersion: VERSION_ID`).
     3. `PATCH https://api.appstoreconnect.apple.com/v1/reviewSubmissions/{SUBMISSION_ID}` (`{"data": {"type": "reviewSubmissions", "id": "<SUBMISSION_ID>", "attributes": {"submitted": true}}}`).
   - Dönen yanıtta `state == "WAITING_FOR_REVIEW"` değerini doğrula, geçici doğrulama betiklerini temizle (`git status` temiz olmalı) ve kullanıcıya nihai App Store Connect Sürüm ID, Build Numarası ve `WAITING_FOR_REVIEW` durum raporunu sun!
