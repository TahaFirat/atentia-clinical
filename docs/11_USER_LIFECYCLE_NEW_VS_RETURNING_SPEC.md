# `11_USER_LIFECYCLE_NEW_VS_RETURNING_SPEC.md`
## ATENTIA V6 — Yeni Kullanıcı vs. Eski (Dönen) Kullanıcı Yaşam Döngüsü ve Akıllı Yönlendirme Mimarisi

> **Temel Kural:** Uygulama açıldığı milisaniyede kullanıcının **yeni mi** yoksa **mevcut (dönen) kullanıcı mı** olduğunu yerel veritabanından (`IndexedDB` + `FocusShieldStore`) deterministik olarak tespit eder ve her iki gruba tamamen farklı, pürüzsüz bir deneyim sunar.

---

## 1. KULLANICI DURUM TESPİTİ (`resolveInitialAppRoute`)

`src/protocol/userLifecycle.ts` içinde saf (*pure*) ve birim testlerle doğrulanabilir karar fonksiyonu tanımlanır:

### 1.1 Veri Girdileri (`UserLifecycleInputs`)
- `profile.onboardingCompleted?: boolean` (`UserProfileRecord` üzerine eklenen kalıcı bayrak)
- `profile.protocolStartedAtEpochMs: number | null`
- `sessionsCount: number` (`db.assessmentSessions` kayıt sayısı)
- `exerciseHistoryCount: number` (`db.exerciseSessions` kayıt sayısı)
- `shieldSessionsCount: number` (`focusShieldState.sessions` kayıt sayısı)
- `hasActiveShieldSession: boolean` (`focusShieldState.activeSession !== null`)

### 1.2 Eski (Dönen) Kullanıcı Tanımı (`isReturningUser`)
Aşağıdaki koşullardan **en az biri** doğruysa kullanıcı **Eski / Dönen Kullanıcıdır (`isReturningUser = true`)**:
1. `profile.onboardingCompleted === true`
2. `profile.protocolStartedAtEpochMs !== null`
3. `sessionsCount > 0`
4. `exerciseHistoryCount > 0`
5. `shieldSessionsCount > 0`
6. `hasActiveShieldSession === true`

Yukarıdakilerin **hiçbiri** yoksa kullanıcı **Yeni Kullanıcıdır (`isReturningUser = false`)**.

### 1.3 Açılış Yönlendirme Tablosu (`BootRouteDecision`)

| Kullanıcı Durumu | Koşul | Açılış Ekranı (`screen`) | Başlangıç Sekmesi (`initialTab`) | UX Davranışı |
| :--- | :--- | :--- | :--- | :--- |
| **Yeni Kullanıcı** | `!isReturningUser` | `WELCOME` | — | Sade, ferah ilk karşılama ekranı açılır. |
| **Dönen Kullanıcı (Kalkan Aktif)** | `isReturningUser && hasActiveShieldSession` | `PROTOCOL_DASHBOARD` | `SHIELD` | Kullanıcı doğrudan çalışan odak kalkanı geri sayım ekranına iner. |
| **Dönen Kullanıcı (Günlük Kullanım)** | `isReturningUser && !hasActiveShieldSession` | `PROTOCOL_DASHBOARD` | `PROTOCOL` (`Bugün`) | Tanıtım ekranı atlanır; doğrudan kişisel `Bugün` planına iner. |
| **Veri Sıfırlama Sonrası** | `wipeAllUserData()` çağrıldı | `WELCOME` | — | Tüm veriler silindiği için temiz yeni kullanıcı akışına döner. |

---

## 2. YENİ KULLANICI AKIŞI (SADE, ANLAŞILIR, SEÇENEKLİ ONBOARDING)

### 2.1 Yeni Karşılama Ekranı (`WelcomeScreen.tsx`)
Eski karmaşık 3 uzun özellik kartı + teknik alt başlıklar kaldırılır; yerine **tek ekrana sığan, kaydırma gerektirmeyen** kristal netliğinde bir yapı kurulur:

1. **Üst Bar:** Atentia ikonu + yalın başlık (`Atentia`) + sağ üstte sade `TR | EN` dil seçici.
2. **Net Başlık & Değer Önerisi (2 Cümle):**
   - **TR:** *"Dikkat Dağınıklığını Durdur, Odak Gücünü Artır."*
   - **Alt metin:** *"Sosyal medya kalkanı, odak sesleri ve günde 3 dakikalık bilimsel zihin antrenmanı tek yerde."*
3. **3 İkonlu Tek Bakış Özeti (Kompakt Yatay/Liste Özet):**
   - `Uygulama Kalkanı` — Instagram, TikTok ve dikkat dağıtan uygulamaları kilitle
   - `75 sn Odak Ölçümü` — Tepki hızını ve odak puanını milisaniye düzeyinde gör
   - `Günlük 3 dk Antrenman` — 16 bilimsel egzersizle dikkatini ve hafızanı güçlendir
4. **Kişiselleştirme Seçimi (Tek Kartta 2 Hızlı Seçim):**
   - **Hedefin:** `Sosyal Medyayı Azalt` | `Ders & Sınav` | `İş Odaklılığı` | `Güçlü Hafıza`
   - **Yaş Grubun:** `18-24` | `25-34` | `35-44` | `45-54` | `55+`
5. **İki Net Aksiyon Butonu:**
   - **Birincil CTA:** `75 Saniyelik Odak Testiyle Başla →` *(Kişisel odak karnesini çıkarır ve 21 günlük programı kalibre eder)*
   - **İkincil Net Seçenek:** `Şimdi Atla, Doğrudan Uygulamaya Geç` *(Varsayılan dengeli 21 günlük planı oluşturur, `onboardingCompleted: true` işaretler ve anında `Bugün` ekranını açar; kullanıcı testi dilediği zaman `Bugün` veya `Gelişim` sekmesinden başlatabilir!)*
6. **Alt Bilgi:** Tek satır `Bilimsel Yöntem (17 Araştırma)` bağlantısı ve tıbbi feragatname.

### 2.2 Sadeleştirilmiş Ekran Süresi Adımı (`TelemetryInputScreen.tsx`)
75 saniyelik testi ve 6 kısa soruyu bitiren kullanıcının karşısına çıkan ekran süresi ekranı sadeleştirilir:
- **Hızlı 1-Dokunuş Seçenekleri (Üstte):**
  - `Günde ~2 Saat (Düşük)` · `Günde ~4 Saat (Orta)` · `Günde 6+ Saat (Yoğun)`
  - Kullanıcı bunlardan birine dokunduğunda kaydırıcılar otomatik dengeli değerlere ayarlanır; hemen altındaki **`Odak Karnemi Gör →`** butonuna basıp 2 saniyede geçebilir!
- **İsteğe Bağlı Detay Çekmecesi:** `"Detaylı Ayarla veya Ekran Görüntüsü Yükle"` açılır alanı altında mevcut hassas kaydırıcılar ve RAM-içi OCR seçeneği eksiksiz korunur.
- **Atlama Seçeneği:** `"Bu Adımı Atla"` her zaman tek dokunuşla erişilebilirdir.

---

## 3. ESKİ (DÖNEN) KULLANICI DENEYİMİ ("HER ŞEY YERLİ YERİNDE")

Dönen kullanıcı uygulamayı açtığında (`Bugün` sekmesi):

1. **Akıllı Zaman Dilimi Selamlaması & Özet Başlık:**
   - Saat `05:00–11:59`: *"Günaydın"* | `12:00–17:59`: *"İyi günler"* | `18:00–04:59`: *"İyi akşamlar"* (+ isim varsa `"Günaydın, Taha"`).
   - Eğer ilk testten bu yana yeni bir ölçüm varsa net ilerleme rozeti: **`İlk ölçüme göre +9 puan`** (veya henüz test yapmadıysa nazik **`75 sn Odak Testini Yap`** çipi).
2. **Tek Bakışta 3 Temel Gösterge Şeridi:**
   - **Odak Puanı:** `77 / 100` *(veya `Ölçülmedi`)*
   - **Bugün Kalkan:** `45 dk` *(bugünkü doğrulanmış odak süresi)*
   - **Program:** `Gün 5 / 21` *(dokunulduğunda 21 günlük takvim şeridi açılır/kapanır — varsayılan olarak ekranı kalabalıklaştırmaz!)*
3. **Birincil Odak Kartı — Günün 3 Dakikalık Antrenmanı:**
   - Eğer `0/3` veya `1/3` tamamlandıysa en üstte tek büyük buton: **`Sıradaki Egzersizi Başlat`** *(tamamlanmamış ilk egzersizi anında açar)*.
   - Altında sade 3 satırlık liste (`1`, `2`, `3` numaralı egzersizler, süreleri ve tamamlanma tikleri).
   - `3/3` tamamlandığında kart sakin yeşil bir **"Bugünkü Antrenman Tamamlandı"** tebrik durumuna dönüşür.
4. **İkincil Eylem Çubuğu — Hızlı Odak Kalkanı:**
   - Tek temiz kartta: Kalkan aktifse canlı kalan süre (`Kalkan Aktif · 24:12 -> Gör`), boşta ise tek dokunuşla **`Odak Kalkanını Aç`** ve **`20 dk Hızlı Mola`** butonları.
5. **Günün Küçük Alışkanlığı:**
   - Akademik parantez kalabalığı olmadan, tek cümlelik uygulanabilir günlük alışkanlık ve tek dokunuşluk tamamlama butonu.
