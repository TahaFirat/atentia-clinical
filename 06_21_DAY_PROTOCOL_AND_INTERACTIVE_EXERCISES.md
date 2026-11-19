# `06_21_DAY_PROTOCOL_AND_INTERACTIVE_EXERCISES.md`
## ATENTIA — 21 Günlük Dinamik Nöro-Davranışsal Protokol, 4 Etkileşimli Okülomotor Egzersiz Motoru ve İşletim Sistemi Sürtünme Rehberleri

---

## 1. DİNAMİK KİŞİSELLEŞTİRME MOTORU VE BİLİMSEL MÜDAHALE İLKELERİ

Kullanıcının 75 saniyelik batarya, 6 soruluk ölçek ve telemetri sentezi sonucunda oluşan 4 ana eksen puanından (`E_Inhib`, `E_Vigil`, `E_Switch`, `E_Memory`) **en düşük puana sahip olan eksen**, kullanıcının `primaryWeakAxis` (Birincil Odak Ekseni) değeri olarak atanır.

### 1.1 Birincil Zayıf Eksene Göre Dinamik Ağırlıklandırma Kuralı (`src/protocol/personalizer.ts`)
21 günlük protokol iskeleti tüm kullanıcılarda kanıta dayalı 3 haftalık ilerlemeyi (*1. Hafta: Uyaran Sürtünmesi & Otonomik Kalibrasyon*, *2. Hafta: Vijilans & Çalışma Belleği Konsolidasyonu*, *3. Hafta: Kural Esnekliği & Bilişsel Otonomi*) korur; ancak kullanıcının `primaryWeakAxis` değerine göre günlük antrenman dozu otomatik olarak kişiselleştirilir:

| En Zayıf Bilişsel Eksen (`primaryWeakAxis`) | Otomatik Güçlendirilen Egzersiz (+%33 Süre/Deneme Dozu) | Öne Çekilen Çevresel Müdahale Prensibi |
| :--- | :--- | :--- |
| **`IMPULSE_INHIBITION`** (*Dürtü İnhibisyonu*) | **Egzersiz 2: Anti-Sakkad İnhibisyon** (`24` yerine `32` deneme) | [Grüning et al. (PNAS, 2023)](https://www.pnas.org/doi/10.1073/pnas.2213114120) — Kısa video uygulamalarına 3 sn açılış gecikmesi + [Holte & Ferraro (2020)](https://www.tandfonline.com/doi/abs/10.1080/03623319.2020.1737461) Gri Tonlama. |
| **`VIGILANCE_STABILITY`** (*Vijilans Kararlılığı*) | **Egzersiz 1: Foveal Sabitleme / Quiet Eye** (`90 sn` yerine `120 sn`) | [Ward et al. (2017)](https://www.journals.uchicago.edu/doi/full/10.1086/691462) — Derin çalışma bloklarında telefonu fiziksel olarak başka odaya bırakma + 23:00 sonrası ekran kesimi. |
| **`COGNITIVE_FLEXIBILITY`** (*Bilişsel Esneklik*) | **Egzersiz 4: 4-2-6 Rezonans Solunum + Tek Görev Kilidi** (`10` yerine `13` döngü) | [Fitz et al. (2019)](https://scholars.duke.edu/display/pub1402953) — Bildirimleri günde yalnızca 3 sabit pencerede (`11:30`, `16:30`, `20:00`) toplu kontrol etme. |
| **`INTENTION_WORKING_MEMORY`** (*Niyet & Çalışma Belleği*) | **Egzersiz 3: Uzamsal 2-Back (Spatial 2-Back)** (`30` yerine `40` deneme) | [Chiossi et al. (2023)](https://arxiv.org/abs/2302.03714) & [Gollwitzer (1999)](https://www.prospectivepsych.org/publications/implementation-intentions-strong-effects-simple-plans) — Kilit açmadan önce tek cümlelik sesli/zihinsel niyet mühürleme. |

---

## 2. 1. GÜNDEN 21. GÜNE EKSİKSİZ PROTOKOL MATRİSİ (TR & EN TAM METİNLER)

Aşağıdaki 21 günün tamamı `src/i18n/protocolCatalog.ts` içinde eksiksiz yer alır:

| Gün | Hafta Odağı | Atanan Etkileşimli Egzersiz | Bilimsel Dayanak | Günlük Davranışsal Görev (`tr`) | Daily Behavioral Task (`en`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **01** | Uyaran Sürtünmesi | Egzersiz 1: Quiet Eye (`90 sn`) | [Grüning et al., 2023](https://www.pnas.org/doi/10.1073/pnas.2213114120) | En sık açtığınız kısa video uygulamasına işletim sistemi rehberimizle 3 saniyelik açılış gecikmesi tanımlayın. | Configure a 3-second opening delay on your most-used short-video app using our OS friction guide. |
| **02** | Uyaran Sürtünmesi | Egzersiz 2: Anti-Sakkad (`24 deneme`) | [Holte & Ferraro, 2020](https://www.tandfonline.com/doi/abs/10.1080/03623319.2020.1737461) | Saat 21:00'den itibaren telefon ekranınızı Gri Tonlama (Grayscale) moduna alın ve renk ödülünü düşürün. | Switch your phone display to Grayscale mode starting at 21:00 to reduce visual color salience. |
| **03** | Uyaran Sürtünmesi | Egzersiz 4: 4-2-6 Solunum (`120 sn`) | [Fitz et al., 2019](https://scholars.duke.edu/display/pub1402953) | Acil arama dışındaki tüm uygulama bildirimlerini sessize alın; mesajları yalnızca 11:30, 16:30 ve 20:00'de kontrol edin. | Silence non-urgent app notifications and check messages strictly in three daily batches: 11:30, 16:30, and 20:00. |
| **04** | Uyaran Sürtünmesi | Egzersiz 3: Spatial 2-Back (`30 deneme`) | [Ward et al., 2017](https://www.journals.uchicago.edu/doi/full/10.1086/691462) | Bugün bir adet 45 dakikalık odak bloğu boyunca telefonunuzu masada ters çevirmeyin; fiziksel olarak başka bir odaya koyun. | During one 45-minute focus block today, place your smartphone physically in a separate room rather than face-down on your desk. |
| **05** | Uyaran Sürtünmesi | Egzersiz 2: Anti-Sakkad (`24 deneme`) | [Gollwitzer, 1999](https://www.prospectivepsych.org/publications/implementation-intentions-strong-effects-simple-plans) | Eğer-O Zaman planı kurun: "Eğer sıkıldığımda parmağım sosyal akış ikonuna giderse, o zaman telefonu kapatıp 2 derin nefes alacağım." | Set an If-Then plan: "If my thumb reaches for a social feed out of boredom, then I will lock the screen and take two slow breaths." |
| **06** | Uyaran Sürtünmesi | Egzersiz 1: Quiet Eye (`90 sn`) | [Chiossi et al., 2023](https://arxiv.org/abs/2302.03714) | Her ekran kilidi açışından önce "Şu an ne için giriyorum ve kaç dakikada çıkacağım?" sorusunu tek cümleyle yanıtlayın. | Before every screen unlock today, mentally state in one sentence: "What exact task am I opening this for, and when will I exit?" |
| **07** | 1. Hafta Ölçümü | Egzersiz 4: 4-2-6 Solunum + **75 sn RCI Testi** | [Jacobson & Truax, 1991](https://pubmed.ncbi.nlm.nih.gov/2002127/) | Gece şarj istasyonunuzu yatak odasının dışına taşıyın ve 1. Hafta 75 saniyelik RCI yeniden ölçüm bataryasını tamamlayın. | Move your overnight charger outside the bedroom and complete your Week 1 75-second RCI re-assessment battery. |
| **08** | Konsolidasyon | Egzersiz 3: Spatial 2-Back (`30 deneme`) | [Ward et al., 2017](https://www.journals.uchicago.edu/doi/full/10.1086/691462) | Uyandıktan sonraki ilk 30 dakika boyunca hiçbir dikey akış veya haber uygulaması açmadan güne başlayın. | Complete the first 30 minutes after waking without opening any vertical video feed, social app, or news stream. |
| **09** | Konsolidasyon | Egzersiz 1: Quiet Eye (`105 sn`) | [Leroy, 2009](https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html) | Bir görevden diğerine geçmeden önce kağıda "Kaldığım yer ve ilk sonraki adım" notu yazarak dikkat tortusunu temizleyin. | Before switching tasks today, write a one-line "where I stopped and next step" closure note on paper to clear attention residue. |
| **10** | Konsolidasyon | Egzersiz 2: Anti-Sakkad (`28 deneme`) | [Ophir et al., 2009](https://www.pnas.org/doi/10.1073/pnas.0903620106) | Yemek yerken veya yürürken ikinci bir medya uyaranı (kısa video veya sosyal akış) tüketmeme tek-kanal kuralını uygulayın. | Practice single-channel perception today: zero secondary screen or feed consumption while eating or walking. |
| **11** | Konsolidasyon | Egzersiz 3: Spatial 2-Back (`32 deneme`) | [Grüning et al., 2023](https://www.pnas.org/doi/10.1073/pnas.2213114120) | Ana ekranınızdan (Home Screen) tüm sonsuz akış uygulamalarının kısayollarını kaldırın; yalnızca arama çubuğuyla erişin. | Remove all infinite-scroll app icons from your Home Screen so opening them requires deliberate search typing. |
| **12** | Konsolidasyon | Egzersiz 4: 4-2-6 Solunum (`144 sn`) | [Basner et al., 2011](https://pubmed.ncbi.nlm.nih.gov/22025811/) | Öğleden sonra zihinsel yorgunluk anında ekran kaydırmak yerine 2 dakikalık gözler kapalı rezonans solunumu uygulayın. | Replace your afternoon scroll break with a 2-minute eyes-closed resonance breathing reset to restore vigilance stability. |
| **13** | Konsolidasyon | Egzersiz 1: Quiet Eye (`110 sn`) | [Vickers, 1996](https://pubmed.ncbi.nlm.nih.gov/8934848/) | Basılı bir kitap veya uzun makaleden telefonunuza hiç dokunmadan kesintisiz 20 dakika doğrusal okuma yapın. | Complete 20 minutes of uninterrupted linear reading from a physical book or long-form article with your phone out of sight. |
| **14** | 2. Hafta Ölçümü | Egzersiz 2: Anti-Sakkad + **75 sn RCI Testi** | [Jacobson & Truax, 1991](https://pubmed.ncbi.nlm.nih.gov/2002127/) | Son 7 günlük Ekran Süresi / Dijital Denge kilit açma ortalamanızı kaydedin ve 2. Hafta RCI yeniden ölçümünü tamamlayın. | Log your 7-day Screen Time / Digital Wellbeing pickup average and complete your Week 2 RCI re-assessment battery. |
| **15** | Bilişsel Otonomi | Egzersiz 3: Spatial 2-Back (`34 deneme`) | [Monsell, 2003](https://pubmed.ncbi.nlm.nih.gov/12639695/) | Günün en zor bilişsel işini 60 dakikalık tek-kural bloğuna alın; tarayıcıda tek sekme dışında tüm sekmeleri kapatın. | Dedicate a 60-minute single-rule block to your most demanding cognitive work with only one browser tab open. |
| **16** | Bilişsel Otonomi | Egzersiz 2: Anti-Sakkad (`30 deneme`) | [Holte & Ferraro, 2020](https://www.tandfonline.com/doi/abs/10.1080/03623319.2020.1737461) | Bugün tam gün (sabah uyanıştan uykuya kadar) telefonu Gri Tonlama modunda kullanarak görsel tetik sönümlenmesini test edin. | Keep your phone in full-day Grayscale mode from morning until sleep to consolidate visual cue extinction. |
| **17** | Bilişsel Otonomi | Egzersiz 1: Quiet Eye (`120 sn`) | [Ward et al., 2017](https://www.journals.uchicago.edu/doi/full/10.1086/691462) | İki ayrı 50 dakikalık çalışma/üretim bloğunda telefonunuzu farklı odada tutarak kesintisiz bilişsel pencerenizi genişletin. | Execute two separate 50-minute deep work sessions today with your phone kept in another room. |
| **18** | Bilişsel Otonomi | Egzersiz 4: 4-2-6 Solunum (`144 sn`) | [Fitz et al., 2019](https://scholars.duke.edu/display/pub1402953) | 3'lü bildirim gruplama saatlerinize (`11:30 / 16:30 / 20:00`) %100 sadık kalın ve her pencereyi 10 dakika ile sınırlayın. | Maintain strict adherence to your three notification batch windows (`11:30 / 16:30 / 20:00`), capping each check at 10 minutes. |
| **19** | Bilişsel Otonomi | Egzersiz 3: Spatial 2-Back (`36 deneme`) | [Kirby et al., 1999](https://pubmed.ncbi.nlm.nih.gov/10100392/) | Anlık dürtüsel kontrol isteği geldiğinde "10 Dakika Erteleme Kuralı" uygulayın; dürtü sönümlenmesini gözlemleyin. | Apply the "10-Minute Delay Rule" whenever an unplanned urge to check a feed arises, observing urge decay without acting. |
| **20** | Bilişsel Otonomi | Egzersiz 2: Anti-Sakkad (`32 deneme`) | [Chiossi et al., 2023](https://arxiv.org/abs/2302.03714) | Saat 22:30'dan ertesi sabah 08:00'e kadar sıfır algoritmik akış maruziyeti uygulayarak final ölçümüne hazırlanın. | Complete a zero-algorithmic-feed evening from 22:30 until 08:00 tomorrow morning ahead of your final measurement. |
| **21** | Protokol Finali | Tüm 4 Egzersiz Kalibrasyonu + **Final RCI Testi** | [Jacobson & Truax, 1991](https://pubmed.ncbi.nlm.nih.gov/2002127/) | 21. Gün Final Bilişsel Bütünlük Bataryasını tamamlayın; 1. Gün bazal skorunuzla RCI istatistiksel fark raporunuzu karşılaştırın. | Complete the Day 21 Final Cognitive Integrity Battery and review your longitudinal RCI statistical change against Day 1 baseline. |

---

## 3. UYGULAMA İÇİ 4 GERÇEK ETKİLEŞİMLİ NÖRO-OKÜLOMOTOR EGZERSİZ MOTORU

Bu 4 modül statik açıklama kartı değildir; her biri `src/exercises/` dizininde tam ekran HTML5 Canvas / SVG zamanlayıcı olarak çalışan, sonunda performans skorunu hesaplayıp `Dexie.js` `exerciseSessions` tablosuna kaydeden gerçek etkileşimli araçlardır.

### 3.1 Egzersiz 1 — Foveal Sabitleme & Quiet Eye (`src/exercises/QuietEyeEngine.ts` — [Vickers, 1996](https://pubmed.ncbi.nlm.nih.gov/8934848/))
- **Nörobilimsel Amaç:** Dikey kısa video akışlarının yarattığı hiper-sakkadik sıçrama alışkanlığını kırarak foveal sabitleme süresini (*Quiet Eye fixation duration*) uzatmak ve çevresel görsel çeldiricileri bastırmak.
- **Etkileşimli Çalışma Algoritması (`90 sn` varsayılan):**
  1. Ekran merkezinde `2px` çapında karbon merkez noktası ve etrafında `32px` yarıçaplı ince çember (`Anchor Reticle`) çizilir; ekranın alt merkezinde ise başparmak sabitleme halkası (`Hold Pad`) yer alır.
  2. Kullanıcı başparmağını alt sabitleme halkasına basılı tutarken (`pointerdown` kilidi) gözünü ekran merkezindeki noktaya sabitler.
  3. **Çevresel Çeldirici Akışı:** Her `900–1600 ms` aralığında ekranın sağ, sol, üst ve alt periferik bölgelerinde (`merkezden >110px` uzakta) dikey kayan çubuklar ve yüksek kontrastlı sahte bildirim çerçeveleri hızla geçer. Kullanıcı bunlara **tepki vermemelidir**.
  4. **Foveal Doğrulama Mikro-Darbesi (Gaze Verification):** Gözün gerçekten merkeze bakıp bakmadığını doğrulamak için her `3000–5500 ms`'de bir **yalnızca foveal görüşle seçilebilen** merkezdeki `4px` nokta anlık olarak `180 ms` boyunca içi boş elmasa (`◇`) dönüşür. Kullanıcı yalnızca bu merkez elması gördüğünde parmağını `<= 650 ms` içinde anlık kaldırıp tekrar basar (`Micro-Tap Verification`).
- **Hesaplanan Metrikler:** `holdStabilityPercent` (`0–100`), `fovealHitRatePercent`, `peripheralFalseAlarms`, `meanDetectionRtMs`.

### 3.2 Egzersiz 2 — Anti-Sakkad İnhibisyon Antrenmanı (`src/exercises/AntiSaccadeEngine.ts` — [Munoz & Everling, 2004](https://pubmed.ncbi.nlm.nih.gov/14976521/))
- **Nörobilimsel Amaç:** Çevresel görsel alanda aniden çakan bir uyarana otomatik bakma/dokunma refleksini (*prosaccade*) dorsolateral prefrontal korteks ve *Frontal Eye Field (FEF)* üzerinden frenleyip **180° zıt yöne** istemli yönelim üretmek.
- **Etkileşimli Çalışma Algoritması (`24 deneme`, ~90 sn):**
  1. **Merkez Fiksasyon (`1000–1600 ms` rastgele):** Merkezde `+` işareti görünür.
  2. **Gap Paradigması (`200 ms` boşluk):** Merkez `+` kaybolur, ekran `200 ms` tamamen boş kalır ([Munoz & Everling, 2004](https://pubmed.ncbi.nlm.nih.gov/14976521/) *gap effect* ile superior colliculus fiksasyon nöronları serbest bırakılarak refleksif dürtü zorluğu maksimize edilir).
  3. **Periferik Çeldirici Çakması (`120 ms`):** Ekranın Sol (`x = %12`) veya Sağ (`x = %88`) kenarında `#C93B2B` çerçeveli yüksek kontrastlı kare aniden çakar.
  4. **Zıt Yön Hedef Tanıma (`150 ms`):** Çakan karenin **tam zıt kenarında** çok kısa süreli (`150 ms`) ince bir yön oku (`↑` veya `↓`) belirip maskelenir. Kullanıcı çakan kareye bakarsa/dokunursa karşı taraftaki oku kaçırır!
  5. **Yanıt:** Kullanıcı karşı taraftaki hedef kutuda `[ ↑ ]` veya `[ ↓ ]` seçimini yapar. Çakan çeldirici tarafa dokunulursa anında `prosaccadeReflexError` kaydedilir.
- **Hesaplanan Metrikler:** `antiSaccadeAccuracyPercent`, `reflexiveErrors`, `medianCorrectAntiRtMs`.

### 3.3 Egzersiz 3 — Uzamsal Çalışma Belleği: Spatial 2-Back (`src/exercises/SpatialTwoBackEngine.ts` — [Jaeggi et al., 2008](https://pubmed.ncbi.nlm.nih.gov/18443283/))
- **Nörobilimsel Amaç:** Sürekli akış tüketiminin daralttığı görsel-uzamsal çalışma belleği güncelleme (*updating*) kapasitesini genişletmek.
- **Etkileşimli Çalışma Algoritması (`30 deneme` × `2800 ms` = `84 sn`):**
  1. Ekran merkezinde `1px` `#E4E4E0` çizgilerle ayrılmış `3×3` kare ızgara (9 konum: `0`–`8`, merkez `4` dahil) yer alır.
  2. Her denemede bir hücre `500 ms` boyunca `#111111` ile dolar, ardından `2300 ms` boş ızgara kalır.
  3. Eğer o an yanan hücre ($p_t$), **tam 2 adım önceki** denemede yanan hücreyle aynıysa ($p_t === p_{t-2}$, $t \ge 2$), kullanıcı alttaki `[ 2-GERİ EŞLEŞME / MATCH ]` butonuna dokunur.
  4. Dizi üreticisi tam `9` adet gerçek `2-back` eşleşmesi (%30) ve dikkat çeldirici olarak `3` adet `1-back` / `3-back` tuzak (*lure*) denemesi üretir.
  5. **Adaptif Zorluk:** Kullanıcının son 2 oturumdaki doğruluğu `%88` ve üzerindeyse başlangıçta isteğe bağlı `Spatial 3-Back` modu kilidi açılır.
- **Hesaplanan Metrikler:** `hitCount`, `falseAlarmCount`, `omissionCount`, Sinyal Belirleme Kuramı duyarlılık indeksi $d' = Z(\text{HitRate}_{\text{adj}}) - Z(\text{FARate}_{\text{adj}})$.

### 3.4 Egzersiz 4 — Otonomik Vagal Kalibrasyon: 4-2-6 Rezonans Solunum (`src/exercises/ResonanceBreathingEngine.tsx` — [Lehrer, Vaschillo & Vaschillo, 2000](https://pubmed.ncbi.nlm.nih.gov/10999236/))
- **Nörobilimsel Amaç:** Yüksek hızlı dijital uyarılma sonrası sempatik tonusu düşürüp uzatılmış ekshalasyon (`6 sn`) ile vagal fren ve prefrontal yürütücü kontrolü yeniden devreye sokmak (`5.0 nefes/dk` = `12 sn/döngü`).
- **Etkileşimli Çalışma Algoritması (`10 döngü` = `120 sn`):**
  1. **Nefes Al (İnhalasyon — `4000 ms`):** Merkezdeki minimalist geometrik çember `r = 44px` boyutundan `r = 112px` boyutuna pürüzsüz kosinüs interpolasyonuyla genişler; başlangıçta tek `Haptics.impact({ style: ImpactStyle.Light })` vurur.
  2. **Tut (Retansiyon — `2000 ms`):** Çember `r = 112px` sabit kalır; merkezde `tabular-nums` milisaniye sayacı akar.
  3. **Uzatılmış Nefes Ver (Ekshalasyon — `6000 ms`):** Çember `r = 112px`'den `r = 44px`'e yavaşça daralır; geçiş anında tek hafif haptik darbe verilir ki kullanıcı ekranına bakmadan gözleri kapalı da uygulayabilsin.
- **Hesaplanan Metrikler:** `completedCycles`, `totalDurationSec`, `adherenceRatioPercent` (`10/10` tamamlandığında `%100`).

---

## 4. İŞLETİM SİSTEMİNE DUYARLI GÖRSEL SÜRTÜNME REHBERLERİ (`Capacitor.getPlatform()`)

`OSFrictionGuideModal` bileşeni `Capacitor.getPlatform()` çıktısını okur (`'ios'` veya `'android'`; `'web'` ise kullanıcının sekme seçmesine izin verir) ve ilgili işletim sisteminin gerçek yerel menü adımlarını gösterir:

### 4.1 `ios` Kullanıcıları İçin Yerel Kurulum Rehberi (TR & EN)
1. **iOS Kestirmeler (Shortcuts) ile 3 Saniyelik Bilinçli Açılış Gecikmesi ([Grüning et al., 2023](https://www.pnas.org/doi/10.1073/pnas.2213114120)):**
   - **Adım 1:** iPhone'unuzda yerleşik **Kestirmeler (Shortcuts)** uygulamasını açın ve alt sekmeden **Otomasyon (Automation)** -> sağ üst **`+`** düğmesine dokunun.
   - **Adım 2:** Listeden **Uygulama (App)** tetikleyicisini seçin -> Hedef kısa video/sosyal uygulamaları işaretleyin -> **"Açıldığında (Is Opened)"** ve **"Hemen Çalıştır (Run Immediately)"** seçeneklerini aktif edip İleri'ye dokunun.
   - **Adım 3:** **"Yeni Boş Otomasyon"** seçin -> İşlem arama çubuğuna **`Bekle` (`Wait`)** yazıp ekleyin ve süreyi **`3 saniye`** yapın.
   - **Adım 4:** Altına **`Uyarı Göster` (`Show Alert`)** işlemini ekleyin ve metne *"Bu uygulamayı hangi somut niyetle açtınız?"* yazıp **Bitti**'ye dokunun. *(Artık her otopilot dokunuşunda 3 saniyelik prefrontal fren devreye girer.)*
2. **iOS Üç Kez Yan Düğme ile Anlık Gri Tonlama ([Holte & Ferraro, 2020](https://www.tandfonline.com/doi/abs/10.1080/03623319.2020.1737461)):**
   - **Ayarlar > Erişilebilirlik > Ekran ve Metin Puntosu > Renk Filtreleri** menüsünden **Gri Tonlama**'yı seçin; ardından **Erişilebilirlik > Erişilebilirlik Kestirmesi** altından **Renk Filtreleri**'ni işaretleyin. Yan düğmeye 3 kez basarak istediğiniz an renkleri kapatıp açabilirsiniz.

### 4.2 `android` Kullanıcıları İçin Yerel Kurulum Rehberi (TR & EN)
1. **Samsung OneUI — Modlar ve Rutinler (Modes & Routines) ile 3 Saniye Gecikme & Gri Tonlama:**
   - **Adım 1:** **Ayarlar > Modlar ve Rutinler** -> alt sekmeden **Rutinler** -> **`+`** düğmesine dokunun.
   - **Adım 2:** **"Bu rutini ne başlatacak? (Eğer / If)"** kısmından **Uygulama açıldı**'yı seçip kısa video uygulamalarınızı işaretleyin.
   - **Adım 3:** **"Bu rutin ne yapacak? (O zaman / Then)"** kısmından **Ekran > Gri Tonlama (Açık)** ve **Gelişmiş > Bir sonraki işlemden önce bekle (`3 sn`)** + **Özel Bildirim Göster** (*"Bilinçli niyet kontrolü"*) adımlarını ekleyip kaydedin.
2. **Saf Android (Google Pixel / Xiaomi HyperOS) — Dijital Denge & Uyku Vakti Gri Tonlama:**
   - **Adım 1:** **Ayarlar > Dijital Denge ve Ebeveyn Denetimleri > Kontrol Paneli** menüsünü açın.
   - **Adım 2:** Kısa video uygulamalarının yanındaki kum saati simgesine dokunarak **Günlük Uygulama Zamanlayıcısını `20 dakika`** olarak kilitleyin.
   - **Adım 3:** **Dijital Denge > Uyku Vakti Modu > Özelleştir > Ekran Seçenekleri** altından **Gri Tonlama (Grayscale)** seçeneğini saat `21:00 – 08:00` aralığı için otomatik hale getirin.
