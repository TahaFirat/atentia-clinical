# `12_AT_A_GLANCE_UI_SIMPLICITY_AND_5_TABS_SPEC.md`
## ATENTIA V6 — Tek Bakışta Anlaşılır Arayüz (At-a-Glance UI), Yalın Dil Sözlüğü ve 5 Sekme Spesifikasyonu

> **Tasarım Prensibi:** *"Mükemmel sadelik, özellik eksiltmek değil; karmaşayı gizleyip doğru anda doğru tek şeyi göstermektir."* (Dieter Rams & Apple Human Interface Guidelines).

---

## 1. YALIN İNSAN DİLİ SÖZLÜĞÜ (JARGON TEMİZLİĞİ)

Ana ekranlarda ve kart başlıklarında kullanılan tüm ağır akademik terimler aşağıdaki sade karşılıklarla değiştirilir (teknik parametreler yalnızca **"Detaylı Bilimsel Veriler"** açılır çekmecesinde gösterilir):

| Eski Karmaşık / Akademik İfade | Yeni Yalın Türkçe (`tr`) | Yeni Yalın İngilizce (`en`) |
| :--- | :--- | :--- |
| `OS Uygulama Kalkanı + Psikofizik Laboratuvarı` | **Uygulama Kalkanı & Odak Merkezi** | **App Shield & Focus Studio** |
| `Bilişsel Bütünlük Endeksi (CII)` / `CII Skoru` | **Odak Puanı** | **Focus Score** |
| `Medyan RT` / `Ham Medyan Tepki Süresi` | **Tepki Hızı** | **Reaction Speed** |
| `Kural Geçiş Maliyeti` / `Net Switch Cost` | **Geçiş Hızı** | **Switch Speed** |
| `SART Dürtü Hatası` | **Dürtü Kontrolü** | **Impulse Control** |
| `Haftalık RCI Gelişim Eğrisi` | **Odak Gelişim Grafiği** | **Focus Progress Chart** |
| `Klinik Ses Modülasyonu` | **Odak Sesleri** | **Focus Sounds** |
| `OS Kalkan Durumu & Hedef Uygulamalar` | **Engellenecek Uygulamalar** | **Blocked Apps** |
| `16 Klinik Egzersiz` | **16 Zihin Egzersizi** | **16 Brain Trainings** |
| `Bazal Değerlendirme` | **İlk Odak Ölçümü** | **First Focus Check** |

---

## 2. BEŞ SEKMENİN TEK BAKIŞTA (AT-A-GLANCE) MİMARİSİ

Alt gezinme çubuğu (`fixed inset-x-0 bottom-0 z-40`) her zaman ekrana sabitlenir ve 5 net sekmeden oluşur:
**`Kalkan` · `Bugün` · `Oyunlar` · `Gelişim` · `Profil`**

### 2.1 Sekme 1: `Kalkan` (`FocusShieldHub.tsx`) — Tek Kartta Zahmetsiz Odak
Eski 5 katlı kutu yığını yerine **iki net mod**:

#### A) Kalkan Aktif veya Duraklatılmışken (Sıfır Dağınıklık Modu)
- En üstte sakin, odaklanmış **Canlı Geri Sayım Kartı** (`44:18` büyük `tabular-nums` sayaç, korunan uygulama sayısı rozeti, canlı ses seçici çipleri ve `Pause 5m` / `End Session` veya `Katı Mod Aktif` kilidi).
- Aktif odak sırasında kullanıcının dikkatini dağıtmamak için kurulum kartları geri plana çekilir.

#### B) Kalkan Boşta İken (Tek Birleşik Başlatma Kartı)
1. **Üst Durum Özeti (Kompakt Başlık + 2 Net Sayı):**
   - Başlık: `Odak Kalkanı` + durum rozeti (`Kalkan Hazır` / `İzin Gerekli` / `Yerel Zamanlayıcı`).
   - Yan yana yalnızca **2 temel metrik**: `Bugün Odak` (`45 dk`) ve `Engellenen Girişim` (`3`). *(Boş 4 kutulu tablo kaldırılır).*
2. **İzin Gerekiyorsa Tek Adımlı Rehber Kartı:**
   - iOS'ta Screen Time izni henüz verilmediyse tek butonlu net kart (`Ekran Süresi İzni Ver`); Android'de eksik izin varsa numaralı tek tıkla `Aç` kartları. İzin tamamsa bu kutu tamamen gizlenir!
3. **Tek Birleşik "Odak Oturumu Başlat" Kartı:**
   - **Engellenecek Uygulamalar:** Seçili uygulamaların net özeti (`Instagram, TikTok +1`) ve `Uygulama Seç / Düzenle` açılır alanı (veya iOS'ta doğrudan Apple uygulama seçici).
   - **Süre:** Tek bakışta 6 temiz hap buton (`15 dk`, `25 dk`, `45 dk`, `60 dk`, `90 dk`, `2 sa`).
   - **Odak Sesi:** 5 devasa kart yerine kompakt seçilebilir satırlar/çipler + tek tıkla ses önizleme (`Preview Audio` / `Sesi Önizle`) ikonu.
   - **Katı Mod Anahtarı** + En altta tam genişlikte net **`Odak Kalkanını Başlat` (`Start Focus Shield`)** birincil aksiyon butonu!
4. **Otomatik Günlük Saatler:**
   - Sabah, çalışma ve akşam odak saatleri tek satırlık temiz anahtar kartları olarak listelenir (`Açık` / `Kapalı` + `Ekle`).
5. **Son Oturumlar (Akıllı Gizleme / Açılır Alan):**
   - Yalnızca en az 1 tamamlanmış oturum varsa kompakt özet olarak görünür; hiç oturum yoksa kalabalık yapmaz.

---

### 2.2 Sekme 2: `Bugün` (`PROTOCOL`) — Kişisel Günlük Merkez
```text
+--------------------------------------------------+
|  Günaydın, Taha                     [Gün 5 / 21] |
|  Bugünkü odak planın hazır                       |
|                                                  |
|  +--------------+ +--------------+ +-----------+ |
|  | Odak Puanı   | | Bugün Kalkan | | Tamamlanan| |
|  |   77 / 100   | |    45 dk     | |   1 / 3   | |
|  +--------------+ +--------------+ +-----------+ |
|                                                  |
|  +--------------------------------------------+  |
|  | GÜNÜN ZİHİN ANTRENMANI (~3 dk)  [Karıştır] |  |
|  |  [1] Hızlı Ayıklama Şelalesi · 45 sn  [✓]  |  |
|  |  [2] Yol Çizici · 5 Tur            [Başla] |  |
|  |  [3] Refleks Kalkanı · 45 sn       [Başla] |  |
|  |                                            |  |
|  |  [    SIRADAKİ EGZERSİZİ BAŞLAT  ->     ]  |  |
|  +--------------------------------------------+  |
|                                                  |
|  +--------------------------------------------+  |
|  | HIZLI ODAK KALKANI                         |  |
|  | [ Kalkanı Aç ]          [ 20 dk Hızlı Mola]|  |
|  +--------------------------------------------+  |
|                                                  |
|  +--------------------------------------------+  |
|  | GÜNÜN KÜÇÜK ALIŞKANLIĞI                    |  |
|  | "Yatmadan 30 dk önce telefonu..."  [Tamam] |  |
|  +--------------------------------------------+  |
+--------------------------------------------------+
```
- `Gün 5 / 21` rozetine dokunulduğunda 7 günlük hızlı gün seçici zarifçe açılır/kapanır (veya tek satır kompakt şerit olarak durur); ekran asla boğulmaz.

---

### 2.3 Sekme 3: `Oyunlar` (`EXERCISES`) — 16 Özgün İkonlu Bilişsel Antrenman
- 16 egzersizin her birine kendi bilişsel alanını anlatan **farklı ve anlamlı vektör ikon** atanır (`Grid3X3`, `Palette`, `LayoutGrid`, `Route`, `Compass`, `ScanSearch`, `Layers`, `Shield`, `Sparkles`, `Scale`, `Shuffle`, `Waypoints`, `Filter`, `KeyRound`, `Radar`, `Wind`).
- Kart yapısı tek bakışta taranabilir hale getirilir:
  - Sol: Renkli özel ikon rozeti (`44×44px`)
  - Orta: Egzersiz adı + tek satır net fayda açıklaması + son doğruluk rozeti (`%92`)
  - Sağ / Alt: Net **`Başlat`** butonu (ücretsiz pakette kilitli olanlarda zarif `Pro` kilidi).

---

### 2.4 Sekme 4: `Gelişim` (`RCI_CHART`) — Anlaşılır İlerleme & Karne
- **3 Net Özet Kartı:** `Odak Puanı (77/100)`, `Tepki Hızı (284 ms)`, `7 Günlük Kalkan (3 sa 10 dk)`.
- **4 Temel Odak Becerisi (Doğrudan Görünür):**
  - *Dürtü Kontrolü*, *Kesintisiz Dikkat*, *Zihinsel Çeviklik*, *Çalışma Hafızası* ilerleme çubukları (`Güçlü` / `Geliştirilebilir` etiketleriyle) doğrudan bu sekmede görünür — kullanıcının ayrı bir rapor ekranı aramasına gerek kalmaz!
- **Odak Gelişim Grafiği:** İlk test ile sonraki testlerin karşılaştırması ve tek cümlelik net yorum.
- **Yeni 75 sn Ölçüm Yap** birincil aksiyonu ve **Tam Karneyi Aç / Paylaş** butonu.

---

### 2.5 Sekme 5: `Profil` (`SETTINGS`) — Sıfır Emoji, Tam Kontrol ve Şeffaf İptal
- Tüm emojiler kaldırılıp temiz çizgisel ikonlarla değiştirilir.
- **3 Net Kart:**
  1. **Profil & Odak Hedeflerin:** İsim, öncelikli hedef, günlük zaman kazanım hedefi (`1 sa`, `1.5 sa`, `2 sa`) ve yaş grubu.
  2. **Üyelik & Tek Dokunuşla İptal Merkezi:** Aktif paket durumu, **`Aboneliği Yönet / Tek Dokunuşla İptal Et`**, açılır **"Nasıl İptal Edilir? (Sıfır Risk)"** rehberi ve **Satın Alımları Geri Yükle**.
  3. **Tercihler, Bilimsel Kaynakça & Gizlilik:** Ses efektleri, bildirimler, **Aydınlık / Koyu Tema**, **Türkçe / İngilizce**, `17 Bilimsel Araştırma`, `Yasal Bağlantılar` ve `Tüm Yerel Verileri Sil`.
