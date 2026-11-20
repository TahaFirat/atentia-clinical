# `10_MARKET_RESEARCH_AND_UX_BENCHMARK.md`
## ATENTIA V6 — Küresel Piyasa Araştırması, Rakip UX Analizi ve "Mükemmel Sadelik" Tasarım İlkeleri

> **Amaç:** Atentia'nın mevcut karmaşık/akademik görünümünü ortadan kaldırıp; **Headspace, Calm, Opal, One Sec, Endel, Elevate, Impulse, Lumosity ve Apple Health** seviyesinde — hatta tek çatı altında hepsinden daha bütünlüklü — **tek bakışta anlaşılır, eski ve yeni kullanıcıyı kusursuz ayıran, ödenen her kuruşun karşılığını hissettiren** bir ürüne dönüştürmek için yapılan kapsamlı pazar ve UX araştırmasıdır.

---

## 1. MEVCUT UYGULAMADAKİ (V5) TEMEL SORUNLARIN TEŞHİSİ

Kullanıcı geri bildirimi ve ekran denetimi sonucunda tespit edilen **6 kritik UX problemi**:

1. **Eski ve Yeni Kullanıcının Ayırt Edilmemesi (`App.tsx`):**
   - Uygulama her açılışta (`useState<AppScreenId>('WELCOME')`) kullanıcıyı ilk kez indirmiş gibi uzun tanıtım/karşılama ekranına (`WelcomeScreen`) düşürüyor.
   - Oysa geri dönen (*eski*) bir kullanıcı uygulamayı açtığında tanıtım metni okumak değil; **0 saniye gecikmeyle** doğrudan ya aktif **Odak Kalkanı sayacını** ya da **Bugünkü 3 dakikalık kişisel planını** görmek ister.
2. **Yeni Kullanıcı İçin Zorunlu 10 Ekranlık Yorucu Başlangıç:**
   - İlk kez gelen kullanıcı uygulamayı görebilmek için zorunlu olarak: *Karşılama → Duruş Kilidi → Isınma → SART → PVT → Kural Geçişi → Bellek Kapısı → 6 Psikometrik Soru → Karmaşık Ekran Süresi Kaydırıcıları/OCR → Paywall → Karne* olmak üzere **10 ardışık ekrandan** geçmek zorunda kalıyor.
   - Yeni kullanıcıya hem **"75 Saniyede Odak Seviyemi Ölç (Önerilen)"** hem de **"Şimdi Atla, Doğrudan Uygulamaya Geç"** özgürlüğü tanınmalı; ekran süresi adımı ise 5 kaydırıcı yerine **tek dokunuşluk hazır seçeneklere (`~2 sa`, `~4 sa`, `~6+ sa`)** indirilmelidir.
3. **Ağır Akademik Jargon ve Metin Yığını:**
   - Ana ekranlarda kullanıcıya *"Psikofizik Laboratuvarı"*, *"0–100 Bilişsel Bütünlük Endeksi (CII)"*, *"Haftalık RCI"*, *"Medyan RT"*, *"Kural Geçiş Maliyeti"*, *"Uyaran Sürtünmesi"*, *"Gollwitzer (1999)"*, *"Web Yerel Zamanlayıcı Modu"* gibi teknik terimler gösteriliyor.
   - Kullanıcı *"Neyi, nerede okumalıyım?"* yorgunluğu yaşıyor. Bilimsel derinlik **arka planda motor olarak çalışmalı**, ön yüzde ise **yalın, sıcak ve net insan dili** (*Odak Puanı, Tepki Hızı, Odak Sesleri, Bugünkü Planın*) kullanılmalıdır.
4. **`Bugün` Sekmesinde 5 Ayrı Kartın Birbiriyle Yarışması:**
   - Üstte koyu dev kart, altında 7 günlük takvim kutusu, altında 3 egzersiz kartı, altında akademik alışkanlık paragrafı, en altta tekrar koyu bir Kalkan tanıtım kartı yer alıyor. Tek bakışta *"Şimdi neye basacağım?"* sorusunun tek bir net cevabı yok.
5. **`Kalkan` Sekmesinde İç İçe Geçmiş Teknik Kutular ve Dikey Kaydırma Yorgunluğu:**
   - Kalkan başlatma butonu ekranın çok altında kalıyor; üstte 4 metrik kutusu, altında teknik durum kartı, altında 6 süre butonu + 5 dev ses kartı, altında programlar ve en altta boş oturum geçmişi üst üste biniyor.
6. **Görsel Tekdüzelik ve Algılanan Değer Eksikliği:**
   - `Oyunlar` sekmesindeki 16 egzersizin tamamında aynı kalp atışı (`Activity`) ikonu kullanılıyor; görsel ayrışma yok. `Profil` sekmesinde ise klinik ciddiyetle bağdaşmayan emojiler (`📚`, `💼`, `🇹🇷`) bulunuyor.

---

## 2. DÜNYA LİDERİ UYGULAMALARIN UX ANALİZİ (BENCHMARK MATRİSİ)

| Uygulama | Kategori | Yeni Kullanıcı Deneyimi (İlk 60 sn) | Eski (Dönen) Kullanıcı Deneyimi | Tek Bakışta Sadelik (At-a-Glance) Sırrı |
| :--- | :--- | :--- | :--- | :--- |
| **Elevate** | Bilişsel Antrenman | Hızlı mini-test ile seviye belirler veya hedef seçtirir; form doldurtmaz. | Açıldığı anda doğrudan **"Günün 3 Antrenmanı"** kartı ve tek büyük **"Başlat"** butonu gelir. | Derin istatistikleri `Gelişim` sekmesine saklar; ana ekranda yalnızca bugünkü 3 adım vardır. |
| **Headspace & Calm** | Zihin & Odak | Sakin nefes/hedef seçimiyle duygusal bağ kurar; tek bir "Sıradaki Adım" sunar. | Saat dilimine duyarlı selamlama (*Günaydın / İyi akşamlar*) ve tek dokunuşla kaldığı yerden devam kartı gösterir. | %60+ boş alan (*whitespace*), kart başına tek aksiyon, sıfır teknik terim. |
| **Opal** | Ekran Süresi Kalkanı | Kaybedilen zamanı net gösterir, izinleri tek adımlı güven verici kartla alır. | Uygulama açılır açılmaz kalkanın aktif olup olmadığı ve tek dokunuşla başlatma anahtarı görünür. | Karmaşık ayarları gizler; ana yüzeyde sadece **Hedef Uygulamalar + Süre + Başlat** vardır. |
| **One Sec & Endel** | Dürtü Freni & Odak Sesi | Sıfır kurulum karmaşası; tek ekranda ne işe yaradığını yaşatır. | Açıldığı an tek dokunuşla ses/odak modunu başlatır; aktifken ekranda yalnızca sakin sayaç kalır. | Odak oturumu aktifken tüm yan menü/metrik kalabalığını gizleyip zihni dinlendirir. |
| **Apple Health** | Klinik & Kişisel Veri | Temel profil bilgisini alır, karmaşık grafikleri boşken gizler. | Özet (*Summary*) ekranında yalnızca anlamlı özet kartları ve net durum etiketleri (*İyi / Dengeli*) gösterir. | **Kademeli Açılım (*Progressive Disclosure*):** Üstte sade özet (`77/100`), dokununca detaylı bilimsel veriler. |

---

## 3. ATENTIA V6 İÇİN 5 ALTIN TASARIM İLKESİ

### İlke 1 — Akıllı Kullanıcı Tanıma (`New User` vs. `Returning User`)
- **İlk Kez Gelen Kullanıcı (`isReturningUser === false`):** Ferah, 3 saniyede okunan sade bir karşılama ekranı görür. Yaş grubunu ve hedefini seçip **75 sn Odak Testiyle Başla** diyebilir veya **Testi Atla, Uygulamaya Geç** ile anında içeri girebilir.
- **Eski / Dönen Kullanıcı (`isReturningUser === true`):** Karşılama ekranını **bir daha asla görmez**.
  - Eğer o anda aktif bir **Odak Kalkanı oturumu** çalışıyorsa doğrudan **`Kalkan`** sekmesindeki sakin geri sayıma iner.
  - Aksi halde doğrudan **`Bugün`** sekmesindeki kişisel günlük planına iner.

### İlke 2 — "3 Saniye / Tek Bakış" Kuralı (Above-the-Fold Discipline)
- Her sekmede kaydırma yapmadan (*above the fold*) en fazla **1 Ana Odak Kartı (Hero)** ve **1 İkincil Eylem Bloğu** görünür:
  - **`Bugün`:** Kişisel durum özeti + tek büyük **"Günün Antrenmanını Başlat (3 Egzersiz · 3 dk)"** kartı + tek satırlık **Hızlı Odak Kalkanı** çubuğu.
  - **`Kalkan`:** Kalkan boşta iken **Tek Birleşik Kalkan Başlatma Kartı** (*Uygulamalar + Süre + Ses Çipleri + Başlat* hepsi tek temiz kartta!); kalkan aktifken yalnızca **Tam Odak Sayaç Konsolu**.
  - **`Oyunlar`:** Kategori filtreleri + her biri kendine özgü vektör ikona sahip net, ferah 16 egzersiz kartı.
  - **`Gelişim`:** 3 net özet kutusu (*Odak Puanı, Tepki Hızı, Haftalık Kalkan*) + 4 temel beceri çubuğu + sade gelişim grafiği.
  - **`Profil`:** Kişisel hedefler + **Üyelik & Tek Dokunuşla İptal** + sade uygulama tercihleri.

### İlke 3 — Sıfır Jargon, Kademeli Bilimsel Derinlik (Progressive Disclosure)
- Ana yüzeyde herkesin anında anlayacağı sade Türkçe/İngilizce kullanılır (*Odak Puanı, Tepki Hızı, Dürtü Kontrolü, Zihinsel Çeviklik*).
- *Ex-Gaussian $\tau$, EZ-Diffusion, RCI katsayısı* ve *17 hakemli akademik makale* kesinlikle silinmez; meraklı kullanıcılar ve mağaza denetimi için **"Detaylı Bilimsel Ölçümler"** açılır çekmecesi altında kusursuz biçimde korunur.

### İlke 4 — Boş Durum (Empty State) Zarafeti
- Henüz tamamlanmış odak oturumu veya egzersiz yoksa kullanıcıya `0 dk`, `0 / 0`, `—` dolu 6 tane boş tablo göstermek yerine; tek cümlelik zarif bir başlangıç yönlendirmesi gösterilir, geçmiş tablolar yalnızca ilk kayıt oluştuğunda belirir.

### İlke 5 — Ödenen Paranın Karşılığını Fazlasıyla Veren Bütünlük
- Piyasada kullanıcılar ekran süresi engelleme için ayrı bir uygulamaya (yıllık \$99), beyin egzersizleri için ayrı bir uygulamaya (yıllık \$40–\$70) ve odak sesleri için ayrı bir uygulamaya (yıllık \$50) ödeme yapmaktadır.
- Atentia Pro; **Gerçek OS Uygulama Kalkanı + 40Hz/Akustik Ses Stüdyosu + 75 sn Milisaniye Odak Karnesi + 16 Prosedürel Zihin Egzersizini** tek bir sakin ve kusursuz uygulamada, şeffaf **3 Gün Ücretsiz Deneme** ve çok daha makul tek üyelikle sunar.
