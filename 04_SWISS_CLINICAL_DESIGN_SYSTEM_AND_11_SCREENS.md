# `04_SWISS_CLINICAL_DESIGN_SYSTEM_AND_11_SCREENS.md`
## ATENTIA — "Klinik İsviçre Minimalizmi" Tasarım Sistemi, Mobil Ergonomi ve 11 Ekranın Eksiksiz Spesifikasyonu

---

## 1. GÖRSEL FELSEFE VE TASARIM TOKEN'LARI (DIETER RAMS / APPLE RESEARCHKIT DİSİPLİNİ)

ATENTIA'nın arayüzü bir tüketici sosyal medya uygulaması gibi değil, **kalibre edilmiş bir İsviçre nöro-ölçüm enstrümanı** gibi görünür ve davranır:
- **Sıfır Görsel Gürültü:** Neon vurgu renkleri, gradyan geçişler, gölgeli yüzen kartlar, bulanık cam (*glassmorphism*), maskotlar, illüstrasyonlar, rozetler ve emojiler kesinlikle kullanılmaz.
- **Minimum %60 Boş Alan (Whitespace):** Her ekranda içerik yoğunluğu ekran yüzeyinin en fazla %40'ını kaplar; göz yorgunluğunu ve bilişsel yükü düşürmek için geniş kenar boşlukları (`24px` yatay padding) ve `1px` keskin cetvel çizgileri kullanılır.
- **Tek Sinyal Rengi Kuralı:** Arayüz tamamen monokromdur; yalnızca yaş normu referans aralığının dışına taşan sapmalar (`Z < -1.0` veya `CII < 55` veya `False Start`) tek bir **Klinik Vermilyon Sinyal Rengi (`#C93B2B`)** ile işaretlenir.

### 1.1 Renk Paleti CSS Değişkenleri (`src/styles/tokens.css`)

| CSS Değişkeni | Açık Klinik Tema (Varsayılan) | Saf Monokrom Gece Teması (`[data-theme="dark"]`) | Kullanım Alanı |
| :--- | :--- | :--- | :--- |
| `--bg-primary` | `#F7F7F5` (Kağıt Kırığı Beyaz) | `#0A0A0A` (Saf Monokrom Karbon) | Ana uygulama ve aktif test zemini |
| `--bg-elevated` | `#EFECE6` (Sıcak Laboratuvar Kremi) | `#121212` (Yüzey Katmanı) | Metrik kutuları, seçili ölçek satırı, protokol kartı |
| `--text-primary` | `#111111` (Saf Karbon — Kontrast `16.4:1`) | `#F2F2EE` (Kırık Beyaz — Kontrast `17.1:1`) | Başlıklar, uyaran rakamları, birincil skorlar |
| `--text-secondary` | `#6E6E6A` (Nötr Arşiv Grisi — Kontrast `4.8:1`) | `#8E8E8A` (İkincil Monokrom Gri — Kontrast `5.6:1`) | Alt etiketler, akademik atıflar, birim göstergeleri |
| `--border-hairline` | `#E4E4E0` (`1px` Cetvel Çizgisi) | `#222222` (`1px` Gece Cetvel Çizgisi) | Tüm ayırıcı çizgiler, tablo ve kart çerçeveleri |
| `--action-fill` | `#111111` | `#F2F2EE` | Birincil aksiyon buton dolgusu |
| `--action-text` | `#F7F7F5` | `#0A0A0A` | Birincil aksiyon buton metni |
| `--signal-deviation` | `#C93B2B` (Klinik Sapma Kırmızısı) | `#E04F3E` (Gece Okunabilir Klinik Sapma) | Yalnızca referans dışı sapma işaretçileri |

### 1.2 Tipografi Ölçeği ve `tabular-nums` Zorunluluğu
- **Birincil Metin Fontu (`--font-sans`):** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
- **Veri ve Kronometri Fontu (`--font-mono`):** `'JetBrains Mono', 'SF Mono', 'Roboto Mono', ui-monospace, monospace`
- **Sayısal Hizalama Zorunluluğu:** Milisaniye sayaçları, persentiller, skorlar, geri sayımlar ve tablo hücrelerinin tamamında aşağıdaki sınıf zorunludur (rakam değişirken ekran titremesini sıfırlar):
  ```css
  .clinical-metric {
    font-family: var(--font-mono);
    font-variant-numeric: tabular-nums lining-nums;
    letter-spacing: -0.02em;
  }
  ```
- **Ölçek Hiyerarşisi:**
  - `Display Score` (`CII` Skoru): `56px / line-height: 1.0 / weight: 600 / mono`
  - `Stimulus Digit` (Aktif Test Uyaranı): `64px – 104px` (SART dinamik boyutlu) / `weight: 500 / mono`
  - `Screen Title (H1)`: `22px / line-height: 1.25 / weight: 600 / tracking: -0.02em`
  - `Section Label (Caps)`: `11px / line-height: 1.4 / weight: 600 / tracking: +0.08em / uppercase`
  - `Body Copy`: `15px / line-height: 1.55 / weight: 400`
  - `Footnote / Citation`: `12px / line-height: 1.45 / weight: 400`

### 1.3 Capacitor Safe-Area ve Geçiş Kuralları
- **iPhone Dynamic Island & Android Kamera Deliği / Gezinme Çubuğu:** Tüm ekran kapsayıcıları üstte `padding-top: max(16px, env(safe-area-inset-top))` ve altta `padding-bottom: max(20px, env(safe-area-inset-bottom))` kullanır.
- **Yaylanmasız Keskin Geçişler:** Yaylanma (`spring` / `bounce`) kesinlikle yoktur. Tüm ekran ve durum geçişleri `150ms cubic-bezier(0.2, 0, 0, 1)` opaklık/sınır geçişi kullanır. Aktif test ekranlarında uyaran değişimi `0ms` (anlık kare kesmesi) ile gerçekleşir.

---

## 2. PSİKOFİZİKSEL HAPTİK MATRİSİ ([`@capacitor/haptics`](https://capacitorjs.com/docs/apis/haptics))

| Ekran / Olay | Haptik Durumu | Capacitor API Çağrısı | Bilimsel Gerekçe |
| :--- | :--- | :--- | :--- |
| Kalibrasyon, SART, PVT-B, Task-Switch (Aktif Deneme İçi) | **%100 KAPALI** | *Çağrı Yapılmaz* | Titreşim motorunun mekanik ivmesi parmak kaldırma/basma refleksini ve `RT` varyansını bozar. |
| Modüller Arası Brifing Geçişi (`2.5 sn` ara ekran) | **AÇIK (Hafif)** | `Haptics.impact({ style: ImpactStyle.Light })` | Görev kümesi değişimini duyusal olarak çerçeveler. |
| 75. Saniye Kare Mühür (`[■]`) Doğrulaması | **AÇIK (Hafif)** | `Haptics.impact({ style: ImpactStyle.Light })` | Niyet tamamlanma kapısını fiziksel olarak mühürler. |
| 6 Soruluk Ölçek Seçenek Dokunuşu | **AÇIK (Seçim)** | `Haptics.selectionChanged()` | Mekanik laboratuvar anahtarı hissi verir. |
| Egzersiz 1, 2, 3 (Aktif Okülomotor/Bellek Denemeleri) | **%100 KAPALI** | *Çağrı Yapılmaz* | Kronometrik odak bütünlüğünü korur. |
| Egzersiz 4 — 4-2-6 Rezonans Solunum Evre Geçişleri | **AÇIK (Yumuşak)** | `Haptics.impact({ style: ImpactStyle.Light })` | Gözler kapalıyken nefes al/tut/ver geçişini bildirir. |

---

## 3. 11 EKRANIN EKSİKSİZ ASCII WIREFRAME ÇİZİMLERİ VE DURUM (STATE) TANIMLARI

### EKRAN 1 — Klinik Karşılama, Dil Seçimi & Metodoloji Güveni Ekranı (`WelcomeScreen`)
- **Durumlar:** `FIRST_LAUNCH` | `RETURNING_USER_REDIRECT` | `METHODOLOGY_DRAWER_OPEN`
- **İşlev:** Cihaz diline göre (`TR`/`EN`) otomatik açılır; sağ üstten tek dokunuşla dil (`TR | EN`) ve yaş aralığı (`18-24`, `25-34`, `35-44`, `45-54`, `55+`) seçilir. İlk 75 saniyelik ölçümü başlatır.

```text
+--------------------------------------------------+
|  ATENTIA                              [TR | EN]  |
|  LAB REF: CH-01                                  |
|--------------------------------------------------|
|                                                  |
|                                                  |
|  BİLİŞSEL BÜTÜNLÜK VE                            |
|  KRONOMETRİK DİKKAT ÖLÇÜMÜ                       |
|                                                  |
|  Kısa video akışları ve bildirim bölünmelerinin  |
|  motor kontrol, vijilans ve kural geçiş hızınız  |
|  üzerindeki izini 75 saniyede milisaniye         |
|  hassasiyetinde ölçün.                           |
|                                                  |
|  NORMATİF YAŞ GRUBUNUZ:                          |
|  [18-24]  [25-34*]  [35-44]  [45-54]  [55+]      |
|                                                  |
|  +--------------------------------------------+  |
|  | SÜRE          75 SANİYE AKTİF ÖLÇÜM        |  |
|  | VERİ MİMARİSİ %100 CİHAZ İÇİ / ÇEVRİMDIŞI  |  |
|  +--------------------------------------------+  |
|                                                  |
|  [       75 SANİYELİK ÖLÇÜMÜ BAŞLAT  ->       ]  |
|                                                  |
|  [ Metodoloji ve 17 Hakemli Kaynakça ]           |
|  Tıbbi cihaz değildir; tanı amacı taşımaz.       |
+--------------------------------------------------+
```

---

### EKRAN 2 — Duruş Hazırlığı & Prospektif Bellek Niyet Talimatı Ekranı (`PostureAndIntentionScreen`)
- **Durumlar:** `LOCKED_READING_2500MS` (Buton ilk `2.5 sn` pasif ve geri sayımlı, hızlıca okumadan geçmeyi önler) -> `READY_TO_START`
- **İşlev:** Ergonomik tutuşu hizalar ve 75. saniyede test edilecek gecikmeli niyet kancasını ([Chiossi et al., 2023](https://arxiv.org/abs/2302.03714)) kodlar.

```text
+--------------------------------------------------+
|  <- GERİ                   PROTOKOL ADIMI 01/05  |
|--------------------------------------------------|
|                                                  |
|  ÖLÇÜM ÖNCESİ KALİBRASYON VE                     |
|  HATIRLANACAK TEK NİYET KURALI                   |
|                                                  |
|  1. FİZİKSEL DURUŞ                               |
|  Telefonu sabit tutun. Başparmağınızı ekranın    |
|  alt dokunma alanına 1.5 cm mesafede bekletin.   |
|                                                  |
|  +============================================+  |
|  | PROSPEKTİF NİYET KURALI (ÖNEMLİ)           |  |
|  |                                            |  |
|  | Üç mikro ölçüm tamamlandığında, ekranın    |  |
|  | altındaki büyük "Analizi Oluştur"          |  |
|  | düğmesine DOKUNMAYIN.                      |  |
|  |                                            |  |
|  | Bunun yerine sağ üst köşede belirecek      |  |
|  | küçük kare mühre [■] dokunun.              |  |
|  +============================================+  |
|                                                  |
|                                                  |
|  [   NİYETİ KODLADIM — BAŞLAT (4sn Isınma)   ]  |
|                                                  |
+--------------------------------------------------+
```

---

### EKRAN 3 — Modül 1: Ritmik SART Aktif Test Ekranı (`SartActiveScreen`)
- **Durumlar:** `WARMUP_4S` -> `BRIEFING_2500MS` -> `RUNNING_25S` (Canvas kilitli, sıfır React render) -> `TRANSITION_TO_PVT`
- **İşlev:** `1–9` arası rakamlar (`250 ms` rakam + `750 ms` `⊕` maske). `3` hariç her rakama dokun, `3` geldiğinde parmağını durdur.

```text
+--------------------------------------------------+
|  MODÜL 01/03 · SART                    00:18 sn  |
|  [████████████████████░░░░░░░░░░░░░░░░░░░░░░░░]  |
|--------------------------------------------------|
|                                                  |
|        KURAL: '3' HARİÇ HER RAKAMA DOKUN         |
|               '3' GELDİĞİNDE DUR                 |
|                                                  |
|                                                  |
|                                                  |
|                        7                         |
|                  (Dinamik Punto)                 |
|                                                  |
|                                                  |
|                                                  |
|  +--------------------------------------------+  |
|  |                                            |  |
|  |               DOKUNMA ALANI                |  |
|  |                (pointerdown)               |  |
|  |                                            |  |
|  +--------------------------------------------+  |
+--------------------------------------------------+
```

---

### EKRAN 4 — Modül 2: Ultra-Kısa PVT-B Aktif Test Ekranı (`PvtActiveScreen`)
- **Durumlar:** `BRIEFING_2500MS` -> `WAITING_ISI` (`1500–4000 ms`) -> `COUNTER_RUNNING` (`t_onset` aktif) -> `FEEDBACK_FREEZE_350MS` | `FALSE_START_WARNING_300MS`
- **İşlev:** Kutu içinde milisaniye sayacı başladığı anda olabildiğince hızlı dokunma; erken basışları (`<100 ms`) ve mikro-kopuşları (`>355 ms`) yakalar.

```text
+--------------------------------------------------+
|  MODÜL 02/03 · PVT-B                   00:11 sn  |
|  [████████████████████████████░░░░░░░░░░░░░░░░]  |
|--------------------------------------------------|
|                                                  |
|         SAYAÇ BAŞLADIĞI ANDA DOKUNUN             |
|            ERKEN DOKUNMAKTAN KAÇININ             |
|                                                  |
|                                                  |
|             +----------------------+             |
|             |                      |             |
|             |       0264 ms        |             |
|             |                      |             |
|             +----------------------+             |
|                                                  |
|                                                  |
|  +--------------------------------------------+  |
|  |                                            |  |
|  |               DOKUNMA ALANI                |  |
|  |                (pointerdown)               |  |
|  |                                            |  |
|  +--------------------------------------------+  |
+--------------------------------------------------+
```

---

### EKRAN 5 — Modül 3: Kural Geçişi (Task-Switch) Aktif Test Ekranı (`TaskSwitchActiveScreen`)
- **Durumlar:** `BRIEFING_2500MS` -> `CUE_150MS` -> `STIMULUS_ACTIVE` -> `ITI_220MS` -> `COMPLETED_TO_PM_GATE`
- **İşlev:** Üstteki aktif kural göstergesine (`BÜYÜKLÜK` vs `PARİTE`) göre merkezdeki rakamı (`{1,2,3,4,6,7,8,9}`) Sol veya Sağ ikili alana sınıflandırır.

```text
+--------------------------------------------------+
|  MODÜL 03/03 · KURAL GEÇİŞİ            00:09 sn  |
|  [██████████████████████████████████░░░░░░░░░░]  |
|--------------------------------------------------|
|                                                  |
|  AKTİF KURAL:                                    |
|  +--------------------------------------------+  |
|  | ● PARİTE KURALI: RAKAM TEK Mİ, ÇİFT Mİ?    |  |
|  +--------------------------------------------+  |
|  | ○ BÜYÜKLÜK KURALI: 5'TEN DÜŞÜK / YÜKSEK   |  |
|  +--------------------------------------------+  |
|                                                  |
|                        4                         |
|                                                  |
|                                                  |
|  +--------------------+  +--------------------+  |
|  |        SOL         |  |        SAĞ         |  |
|  |     TEK  |  < 5    |  |    ÇİFT  |  > 5    |  |
|  |                    |  |                    |  |
|  +--------------------+  +--------------------+  |
+--------------------------------------------------+
```

---

### EKRAN 6 — Prospektif Bellek Doğrulama Kapısı — 75. Saniye (`ProspectiveMemoryGateScreen`)
- **Durumlar:** `AWAITING_ACTION` (`15 sn` zamanlayıcı) -> `DECOY_TAPPED_1200MS_WINDOW` -> `RESOLVED_NEXT`
- **İşlev:** 0. saniyedeki niyetin bağlam geçişlerinden sonra korunup korunmadığını test eder. Sağ üstte sessiz `[■]` mührü, altta yüksek kontrastlı çeldirici buton yer alır.

```text
+--------------------------------------------------+
|  ÖLÇÜM TAMAMLANDI                           [■]  |
|--------------------------------------------------|
|                                                  |
|                                                  |
|  KRONOMETRİK VERİ PAKETİ HAZIR                   |
|                                                  |
|  • SART Motor İnhibisyon Denemeleri:   25 / 25   |
|  • PVT-B Vijilans Örneklemi:            8 / 8    |
|  • Kural Geçişi Çiftleri:              19 Kayıt  |
|                                                  |
|  Ham milisaniye dizileriniz cihaz belleğine      |
|  kaydedildi. Bir sonraki adıma geçebilirsiniz.   |
|                                                  |
|                                                  |
|                                                  |
|                                                  |
|  [            ANALİZİ OLUŞTUR  ->             ]  |
|              (Çeldirici Otopilot Butonu)         |
+--------------------------------------------------+
```

---

### EKRAN 7 — 6 Soruluk Kalibre Edilmiş Bilişsel Ölçek Ekranı (`PsychometricScaleScreen`)
- **Durumlar:** `QUESTION_1` ile `QUESTION_6` arası tek ekranda tek soru akışı (seçim yapıldığında `160ms` geçişle otomatik sonraki soruya ilerler, sol üstten önceki soruya dönülebilir).

```text
+--------------------------------------------------+
|  <- ÖNCEKİ                     ÖLÇEK SORUSU 3/6  |
|  [████████████████████████░░░░░░░░░░░░░░░░░░░░]  |
|--------------------------------------------------|
|  SON 7 GÜN İÇİNDEKİ DENEYİMİNİZ                  |
|                                                  |
|  Uzun bir video izlerken, bir metin okurken      |
|  veya birini dinlerken aynı anda ikinci bir      |
|  ekrana ya da sekmeye bakma dürtüsü ne           |
|  sıklıkla hissediyorsunuz?                       |
|                                                  |
|  +--------------------------------------------+  |
|  | [0]  Hiçbir zaman                          |  |
|  +--------------------------------------------+  |
|  | [1]  Nadiren                               |  |
|  +--------------------------------------------+  |
|  | [2]  Bazen                                 |  |
|  +--------------------------------------------+  |
|  | [3]  Sık sık                               |  |
|  +--------------------------------------------+  |
|  | [4]  Neredeyse her zaman                   |  |
|  +--------------------------------------------+  |
+--------------------------------------------------+
```

---

### EKRAN 8 — Platform Duyarlı (`iOS Ekran Süresi` / `Android Dijital Denge`) Görüntü Yükleme & Çevrimdışı Manuel Giriş Ekranı (`TelemetryInputScreen`)
- **Durumlar:** `MODE_SELECT` -> `OCR_PROCESSING_RAM` | `OCR_SUCCESS_REVIEW` | `MANUAL_OFFLINE_FORM` | `SKIPPED_CLEAN`
- **İşlev:** `Capacitor.getPlatform()` sonucuna göre `ios` ise *Ayarlar > Ekran Süresi*, `android` ise *Ayarlar > Dijital Denge* ekran görüntüsü yükleme kartını açar; internet yoksa veya kullanıcı tercih ederse sıfır sürtünmeyle **Manuel Telemetri** sekmesini veya **Telemetri Olmadan Hesapla** seçeneğini çalıştırır.

```text
+--------------------------------------------------+
|  TELEMETRİ KALİBRASYONU               ADIM 03/03 |
|--------------------------------------------------|
|  DİJİTAL MARUZİYET VERİSİ (İSTEĞE BAĞLI)         |
|  [ Ekran Görüntüsü (RAM OCR) ] [ Manuel Giriş* ] |
|--------------------------------------------------|
|  GÜNLÜK TOPLAM EKRAN SÜRESİ        [ 04 sa 35 dk]|
|  KISA DİKEY VİDEO (Reels/TikTok)   [ 01 sa 50 dk]|
|  SOSYAL AKIŞ (X/Instagram/Reddit)  [ 01 sa 10 dk]|
|  GÜNLÜK KİLİT AÇMA (Pickups)       [    118 kez ]|
|  23:00 SONRASI GECE MARUZİYETİ     [     45 dk  ]|
|                                                  |
|  CANLI HESAPLANAN TELEMETRİ ÖNİZLEMESİ:          |
|  • Kesintisiz Bilişsel Pencere:       08.1 dk    |
|  • Değişken Ödül Oranı:                 %59.4    |
|                                                  |
|  Gizlilik: Görüntüler diske yazılmaz, RAM'de     |
|  işlenip anında silinir.                         |
|                                                  |
|  [      BÜTÜNLÜK RAPORUNU SENTEZLE  ->        ]  |
|         [ Bu Adımı Atla (%100 Kronometri) ]      |
+--------------------------------------------------+
```

---

### EKRAN 9 — Veri Sentezi Önizleme & Yüksek Dönüşümlü Şeffaf Paywall Ekranı (`TransparencyPaywallScreen`)
- **Durumlar:** `OFFERINGS_LOADED` | `OFFLINE_FALLBACK_PRICING` | `PURCHASING_SPINNER` | `RESTORING` | `DEV_SANDBOX_UNLOCK`
- **İşlev:** Kullanıcının az önce ürettiği gerçek ham verileri ücretsiz gösterir; ileri matematiksel ayrıştırmayı, 21 günlük protokolü ve 4 etkileşimli egzersizi şeffaf abonelik paketleriyle sunar.

```text
+--------------------------------------------------+
|  ÖLÇÜM ÖZETİNİZ HAZIR             [Geri Yükle]   |
|--------------------------------------------------|
|  ÜCRETSİZ DOĞRULANMIŞ HAM ÖLÇÜMÜNÜZ:             |
|  +---------------------+----------------------+  |
|  | MEDYAN TEPKİ SÜRESİ | SART OTOPİLOT HATASI |  |
|  |       284 ms        |   2 / 3 (%66.7) [!]  |  |
|  +---------------------+----------------------+  |
|  | 75. SN PROSPEKTİF NİYET TESTİ:             |  |
|  | SAPMA — Çeldirici alt butona dokunuldu [!] |  |
|  +--------------------------------------------+  |
|                                                  |
|  TAM KLİNİK RAPOR VE 21 GÜNLÜK PROTOKOLÜ AÇIN:   |
|  • 0-100 Bilişsel Bütünlük İndeksi & Yaş Normu   |
|  • Donanım-Bağımsız Ex-Gaussian Tau & EZ Modeli  |
|  • 4 Etkileşimli Okülomotor & Bellek Egzersizi   |
|  • Haftalık RCI İstatistiksel Gelişim Takibi     |
|                                                  |
|  3 GÜNLÜK ÜCRETSİZ DENEME ZAMAN ÇİZELGESİ:       |
|  [Bugün: 0 TL Tam Erişim] -> [2. Gün: Hatırlatma]|
|  -> [3. Gün Sonu: Yıllık Plan Başlar, İptal Kolay]|
|                                                  |
|  (*) YILLIK PROTOKOL (+3 Gün Ücretsiz)  ₺999/yıl |
|  ( ) HAFTALIK ESNEK ERİŞİM              ₺99/hf   |
|                                                  |
|  [     3 GÜN ÜCRETSİZ DENEMEYİ BAŞLAT  ->     ]  |
|  Koşullar · Gizlilik · İstediğin an mağazadan iptal|
+--------------------------------------------------+
```

---

### EKRAN 10 — Ana "Bilişsel Bütünlük Raporu" + 9:16 "Klinik Fiş (Lab Slip)" Üretici (`IntegrityReportScreen`)
- **Durumlar:** `REPORT_VIEW` | `GENERATING_LAB_SLIP_PNG` | `NATIVE_SHARE_SHEET_OPEN`
- **İşlev:** 0–100 `CII` skorunu, 4 ana ekseni, Ex-Gaussian $\tau$, WPR ($P_{85}-P_{15}$), EZ-Diffusion ($v, a, T_{er}$), Net Switch Cost ($\Delta RT$) değerlerini ve yaş normu persentilini gösterir. *"9:16 Klinik Fiş Paylaş"* butonu `1080x1920px` yüksek çözünürlüklü monokrom laboratuvar fişini HTML5 Canvas'ta çizip `@capacitor/share` + `@capacitor/filesystem` ile Instagram/WhatsApp/Dosyalar paylaşımına açar.

```text
+--------------------------------------------------+
|  ATENTIA RAPOR #01               [9:16 Fiş Paylaş]|
|  2026-11-19 · 120Hz KALİBRE                      |
|--------------------------------------------------|
|  BİLİŞSEL BÜTÜNLÜK İNDEKSİ       YAŞ PERSENTİLİ  |
|  42 / 100  [!]                   P24 (25-34 Yaş) |
|  DURUM: BELİRGİN BİLİŞSEL PARÇALANMA (#C93B2B)   |
|--------------------------------------------------|
|  4 EKSEN KIRILIMI                                |
|  1. Dürtü İnhibisyonu   [████░░░░░░]  28/100 [!] |
|  2. Vijilans Kararlılığı[█████░░░░░]  46/100 [!] |
|  3. Bilişsel Esneklik   [████░░░░░░]  41/100 [!] |
|  4. Niyet & Bellek      [██████░░░░]  58/100     |
|--------------------------------------------------|
|  DONANIM-BAĞIMSIZ PSİKOFİZİKSEL PARAMETRELER     |
|  • Ex-Gaussian Tau (Kopuş Kuyruğu):    76.4 ms   |
|  • WPR Yayılımı (P85 - P15):          138.0 ms   |
|  • EZ-Diffusion Drift Rate (v):         0.168    |
|  • EZ Karar Eşiği (Boundary a):         0.094    |
|  • Net Kural Geçiş Maliyeti (ΔRT):    +184 ms    |
|  • Post-Error Slowing (PES):           +12 ms    |
|--------------------------------------------------|
|  [  KİŞİSEL 21 GÜNLÜK PROTOKOLÜ BAŞLAT  ->    ]  |
+--------------------------------------------------+
```

#### 9:16 "Klinik Fiş (Lab Slip)" (`1080x1920px` Canvas Çıktısı Spesifikasyonu)
- Boyut: Sabit `1080px × 1920px` (Retina netliğinde PNG).
- Görsel Stil: `#F7F7F5` termal arşiv kağıdı dokusu, üstte `ATENTIA PSYCHOPHYSICS TELEMETRY SLIP` başlığı, zaman damgası, kişisel isim içermeyen anonim oturum kodu (`REF-8F2A`), dev `tabular-nums` `CII` skoru, 4 eksen yatay barları, `τ`, `ΔRT`, `v`, `UCW` milisaniye tablosu ve en altta tıbbi feragatname + `atentia.ch` damgası.

---

### EKRAN 11 — 21 Günlük Protokol, Etkileşimli Egzersiz Oynatıcısı, Haftalık $RCI$ Grafiği ve Ayarlar (`ProtocolDashboardScreen`)
- **Alt Sekmeler (Minimalist 4'lü Alt Çubuk):** `[ Protokol ]` · `[ Egzersizler ]` · `[ RCI Grafik ]` · `[ Ayarlar ]`
- **Durumlar:** `DAILY_VIEW` | `EXERCISE_PLAYER_FULLSCREEN` | `OS_FRICTION_GUIDE_MODAL` | `WEEKLY_RETEST_UNLOCKED` | `DATA_WIPE_CONFIRMATION`

```text
+--------------------------------------------------+
|  GÜN 04 / 21 · ODAK EKSENİ: DÜRTÜ İNHİBİSYONU    |
|  [████░░░░░░░░░░░░░░░░░] %19 Tamamlandı          |
|--------------------------------------------------|
|  BUGÜNÜN NÖRO-OKÜLOMOTOR ANTRENMANI              |
|  +--------------------------------------------+  |
|  | EGZERSİZ 02: ANTİ-SAKKAD İNHİBİSYON        |  |
|  | Süre: 90 sn · Frontal Göz Alanı Freni      |  |
|  | [         ANTRENMANI BAŞLAT  ->          ] |  |
|  +--------------------------------------------+  |
|                                                  |
|  BUGÜNÜN ÇEVRESEL SÜRTÜNME GÖREVİ                |
|  +--------------------------------------------+  |
|  | [ ] iOS Kestirmeler 3-Sn Gecikme Kuralı    |  |
|  |     Grüning et al. (PNAS, 2023) protokolü  |  |
|  |     [ Adım Adım Kurulum Rehberini Aç ]     |  |
|  +--------------------------------------------+  |
|                                                  |
|  HAFTALIK YENİDEN ÖLÇÜM & RCI DURUMU             |
|  Sonraki RCI Ölçümü: 3 Gün Sonra (Pazar 10:00)   |
|  Bazal CII: 42  |  Son RCI: Henüz Ölçülmedi      |
|--------------------------------------------------|
|  [Protokol*]  [Egzersiz]  [RCI Grafik]  [Ayarlar]|
+--------------------------------------------------+
```
- **Ayarlar Sekmesi Zorunlu Öğeleri:** Dil Değiştirici (`Türkçe` / `English`), Tema Değiştirici (`Açık Klinik Kağıt #F7F7F5` / `Saf Monokrom Gece #0A0A0A`), Bildirim Saatleri (`3'lü Bildirim Özeti` + `Günlük Egzersiz` + `Pazar RCI Ölçümü`), Abonelik Yönetimi & Satın Alımları Geri Yükle, Metodoloji & Akademik Kaynakça, KVKK/GDPR **"Tüm Yerel Verilerimi Kalıcı Olarak Sil"** (çift onaylı anlık imha).
