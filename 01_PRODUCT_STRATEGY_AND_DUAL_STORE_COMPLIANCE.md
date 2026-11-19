# `01_PRODUCT_STRATEGY_AND_DUAL_STORE_COMPLIANCE.md`
## ATENTIA — Marka Konumlandırması, Dönüşüm Psikolojisi ve Çift Mağaza (Apple App Store & Google Play Store) Yasal Uyumluluk Kalkanı

---

## 1. MARKA KİMLİĞİ VE MAĞAZA KONUMLANDIRMASI (DUAL-STORE POSITIONING)

### 1.1 Birincil Marka Seçimi ve Mimari Gerekçe
- **Birincil Uygulama Adı:** **ATENTIA**
- **Uygulama Paket Kimliği (Bundle ID / Application ID):** `ch.atentia.clinical`
- **Konumlandırma Arketipi:** *İsviçre Klinik Ölçüm Enstrümanı* (Dieter Rams / Braun donanım disiplini + Apple ResearchKit bilimsel sadeliği).
- **Neden `ATENTIA`?** Popüler uygulama mağazalarındaki oyunlaştırılmış alışkanlık takipçilerinden ve sözde-bilimsel "detoks" sayaçlarından anında ayrışır. Latince *attentio* kökünden türeyen fonetik yapısı hem İngilizce hem Türkçe konuşan kullanıcıda nörobilimsel laboratuvar otoritesi uyandırır, ticari marka çakışması yaratmaz ve mağaza başlık sınırlarına tam oturur.

### 1.2 Apple App Store & Google Play Store Üst Veri (Metadata) Paketi

| Alan | Kısıt | Türkçe (`tr-TR`) | İngilizce (`en-US`) | Karakter Sayısı (TR / EN) |
| :--- | :--- | :--- | :--- | :--- |
| **App Store Uygulama Adı** | Maks. 30 krk. | `ATENTIA: Bilişsel Bütünlük` | `ATENTIA: Cognitive Integrity` | 26 / 28 |
| **App Store Alt Başlık (Subtitle)** | Maks. 30 krk. | `Milisaniye Dikkat Laboratuvarı` | `Millisecond Attention Lab` | 30 / 25 |
| **App Store Tanıtım Metni (Promo)** | Maks. 170 krk. | `75 saniyede ekran kaynaklı dikkat bölünmenizi milisaniye düzeyinde ölçün, cihazdan bağımsız Bilişsel Bütünlük Raporunuzu alın ve 21 günlük okülomotor protokole başlayın.` | `Measure screen-induced attentional fragmentation at millisecond precision in 75 seconds. Unlock your hardware-independent Cognitive Integrity Report and 21-day protocol.` | 169 / 169 |
| **Google Play Uygulama Adı** | Maks. 30 krk. | `ATENTIA: Bilişsel Bütünlük` | `ATENTIA: Cognitive Integrity` | 26 / 28 |
| **Google Play Kısa Açıklama** | Maks. 80 krk. | `75 saniyelik milisaniye dikkat ölçümü ve 21 günlük okülomotor odak protokolü.` | `75-second millisecond chronometry lab & 21-day oculomotor attention protocol.` | 77 / 77 |
| **Birincil Kategori** | Mağaza | `Sağlık ve Fitness` (Alt: `Üretkenlik`) | `Health & Fitness` (Secondary: `Productivity`) | — |
| **Yaş Sınırı** | Mağaza | `4+` (App Store) / `PEGI 3` (Play Store) | `4+` (App Store) / `Everyone` (Play Store) | — |

### 1.3 Eksiksiz Mağaza Uzun Açıklamaları (TR & EN)

#### Türkçe Uzun Açıklama (`tr-TR`)
```text
Dikkat sürenizin kısaldığını tahmin etmeyin; milisaniye hassasiyetinde ölçün.

Kısa dikey video akışları, algoritmik yenileme döngüleri ve sürekli bildirim bölünmeleri; dikkat kapasitesini soyut bir şekilde değil, ölçülebilir motor ve okülomotor izler bırakarak aşındırır. ATENTIA, popüler kültür jargonu veya kanıtlanmamış iddialar yerine, deneysel psikofizik laboratuvarlarında kullanılan kronometrik görevleri doğrudan telefon ekranınıza taşır.

İLK 75 SANİYEDE NÖRO-MOTOR ÖLÇÜM BATARYASI
Uygulamayı açtığınız anda uzun anketlerle vakit kaybetmezsiniz. 75 saniyelik yüksek hassasiyetli dokunmatik kronometri bataryası dört temel bilişsel bileşeni test eder:
• Sürdürülebilir Dikkat ve Motor İnhibisyon (Ritmik SART): Otomatikleşen parmak refleksini (otopilot dokunuşlarını) durdurabilme kapasitenizi ve hata sonrası telafi hızınızı (Post-Error Slowing) ölçer.
• Vijilans Kararlılığı ve Mikro-Kopuşlar (PVT-B): Tepki süresi dağılımınızın Ex-Gaussian sağ kuyruk (Tau) parametresini ayrıştırarak anlık dikkat kopuşlarını saptar.
• Bilişsel Esneklik ve Dikkat Tortusu (Task-Switching): İki farklı kural arasında geçiş yaparken oluşan saf geçiş maliyetini (Net Switch Cost) milisaniye cinsinden hesaplar.
• Prospektif Bellek (Gecikmeli Niyet Koruma): Bağlam değişimleri altında başlangıçtaki niyetinizi koruyabilme becerinizi doğrular.

CİHAZ DONANIMINDAN BAĞIMSIZ MATEMATİKSEL MODELLEME
Farklı ekran yenileme hızları (60Hz / 120Hz) ham tepki süresini etkileyebilir. ATENTIA; Ex-Gaussian dağılım ayrıştırması, Worst Performance Rule (P85-P15) ve EZ-Diffusion karar modelleri kullanarak donanım gecikmesini matematiksel olarak izole eder. Aktif test verilerinizi 6 soruluk doğrulanmış öz-bildirim ölçeği ve Ekran Süresi / Dijital Denge telemetrinizle birleştirerek 0–100 aralığında kişisel Bilişsel Bütünlük İndeksinizi üretir.

21 GÜNLÜK REHABİLİTASYON PROTOKOLÜ VE ETKİLEŞİMLİ EGZERSİZLER
Ölçüm yalnızca başlangıçtır. ATENTIA, en zayıf bilişsel ekseninize göre ağırlıklandırılmış 21 günlük yapılandırılmış bir protokol ve 4 etkileşimli nöro-okülomotor antrenman aracı sunar:
1. Foveal Sabitleme (Quiet Eye): Dikey kaydırma refleksinin zayıflattığı görsel odak sabitleme antrenmanı.
2. Anti-Sakkad İnhibisyon: Çevresel görsel çeldiricilere karşı istemli göz ve dürtü freni eğitimi.
3. Uzamsal Çalışma Belleği (Spatial 2-Back): Aktif zihinsel tutma kapasitesini geliştiren adaptif matris.
4. Otonomik Vagal Kalibrasyon: 4-2-6 sn rezonans solunum regülatörü.

HAFTALIK RCI (GÜVENİLİR DEĞİŞİM İNDEKSİ) TAKİBİ
Her 7 günde bir yapılan yeniden ölçümlerde, skor artışınızın basit alışma etkisinden mi yoksa istatistiksel olarak anlamlı bir bilişsel toparlanmadan mı kaynaklandığını Jacobson-Truax Reliable Change Index (RCI) formülüyle şeffaf biçimde raporlar.

GİZLİLİK VE ÇEVRİMDIŞI MİMARİ
Tüm ölçüm kayıtlarınız yalnızca cihazınızın yerel veritabanında saklanır. Ekran Süresi görüntüsü yüklemeyi seçerseniz görüntü diske kaydedilmeden bellekte ayrıştırılır ve anında silinir; dilerseniz verilerinizi tamamen çevrimdışı olarak manuel girebilirsiniz.

YASAL BİLDİRİM VE TIBBİ FERAGATNAME
ATENTIA tıbbi bir cihaz değildir; herhangi bir psikiyatrik, nörolojik veya gelişimsel durumu (DEHB dahil) teşhis etmez, tedavi etmez veya önlemez. Sunulan tüm metrikler deneysel psikofizik literatürüne dayalı genel bilişsel farkındalık, öz-izleme ve dijital alışkanlık düzenleme amaçlıdır. Tıbbi kararlarınız için daima uzman bir hekime danışınız.
```

#### İngilizce Uzun Açıklama (`en-US`)
```text
Do not guess how fragmented your attention has become—measure it at millisecond precision.

Short-form vertical video feeds, variable-reward refresh loops, and constant notification interruptions leave measurable behavioral signatures on motor control and sustained focus. Instead of pop-psychology buzzwords or unverified claims, ATENTIA brings peer-reviewed psychophysical chronometry directly to your touchscreen.

75-SECOND NEURO-MOTOR ASSESSMENT BATTERY
No lengthy questionnaires before you experience objective measurement. Within the first 75 seconds, ATENTIA evaluates four foundational cognitive domains at sub-millisecond timer resolution:
• Sustained Attention & Motor Inhibition (Rhythmic SART): Measures your capacity to withhold automatic autopilot taps, pre-error speeding slopes, and Post-Error Slowing recovery.
• Vigilance Stability & Micro-Lapses (PVT-B): Extracts the Ex-Gaussian right-tail (Tau) parameter of your reaction time distribution to quantify momentary attentional lapses.
• Cognitive Flexibility & Attention Residue (Task-Switching): Computes hardware-independent Net Switch Cost in milliseconds across unpredictable rule shifts.
• Prospective Memory (Delayed Intention Retention): Tests whether rapid context switching erodes your capacity to execute a delayed behavioral intention.

HARDWARE-INDEPENDENT MATHEMATICAL PSYCHOLOGY
Touchscreen sampling and display refresh rates (60Hz vs. 120Hz) shift raw latency. ATENTIA mathematically isolates cognitive variability from device lag using Ex-Gaussian decomposition, the Worst Performance Rule (P85-P15), and EZ-Diffusion modeling (Drift Rate & Boundary Separation). Active chronometry is fused with a calibrated 6-item psychometric scale and optional Screen Time / Digital Wellbeing telemetry into your 0–100 Cognitive Integrity Index.

21-DAY PROTOCOL & 4 INTERACTIVE OCULOMOTOR EXERCISES
Measurement drives targeted intervention. ATENTIA builds a personalized 21-day behavioral and environmental friction protocol paired with 4 interactive training engines:
1. Foveal Fixation (Quiet Eye): Rebuilds sustained central gaze stability against peripheral visual distractors.
2. Anti-Saccade Inhibition: Strengthens top-down inhibitory control by training opposite-vector responses to sudden peripheral cues.
3. Spatial Working Memory (Spatial 2-Back): Adaptive 90-second grid protocol for working memory updating.
4. Autonomic Vagal Calibration: 4-2-6 second paced resonance breathing regulator.

WEEKLY RELIABLE CHANGE INDEX (RCI) TRACKING
Every 7 days, re-assessments apply the Jacobson-Truax Reliable Change Index (RCI) to distinguish genuine statistical progress from routine practice effects.

OFFLINE-FIRST PRIVACY ARCHITECTURE
Your reaction time trials and longitudinal logs stay strictly on your device. Optional Screen Time screenshots are parsed ephemerally in memory and immediately discarded without disk storage, alongside a zero-network manual telemetry entry option.

NON-MEDICAL DISCLAIMER
ATENTIA is not a medical device and does not diagnose, treat, cure, or prevent any medical, psychiatric, or neurological condition (including ADHD). All metrics are provided strictly for cognitive self-monitoring, educational insight, and digital habit self-regulation. Always consult a qualified healthcare professional before making any medical decisions.
```

### 1.4 TR & EN ASO Anahtar Kelime Matrisi

- **App Store `tr-TR` Keyword Alanı (99/100 karakter, boşluksuz virgülle ayrılmış):**
  `dikkat,odaklanma,ekran süresi,tepki süresi,bilişsel,bellek,odak,telefon bağımlılığı,dijital denge`
- **App Store `en-US` Keyword Alanı (99/100 karakter, boşluksuz virgülle ayrılmış):**
  `attention,focus,screen time,reaction time,cognitive,memory,impulsivity,digital wellbeing,mindful`

| Arama Niyeti Kümesi | Türkçe (`tr-TR`) Hedef Sorgular | İngilizce (`en-US`) Hedef Sorgular | Mağaza Politika Güvenliği |
| :--- | :--- | :--- | :--- |
| **Kısa Video & Kaydırma Yorgunluğu** | ekran süresi azaltma, reels kaydırma bırakma, kısa video odak kaybı, telefon ekran süresi kontrolü | stop doomscrolling, reduce screen time, short video focus loss, scroll friction tool | %100 Güvenli (Davranışsal) |
| **Kronometrik Ölçüm & Odak** | dikkat testi milisaniye, tepki süresi ölçümü, odaklanma egzersizi, sürdürülebilir dikkat | reaction time test ms, sustained attention test, cognitive flexibility test, focus assessment | %100 Güvenli (Psikofiziksel) |
| **Bilişsel Antrenman & Bellek** | çalışma belleği geliştirme, 2-back egzersizi, görsel odak antrenmanı, unutkanlık önleme | spatial 2-back training, working memory exercise, prospective memory, oculomotor focus | %100 Güvenli (Eğitsel/Wellness) |
| **Dijital Sürtünme & Öz-Düzenleme** | uygulama açılış geciktirme, dijital denge protokolü, bildirim yönetimi, derin odaklanma | app opening delay, digital wellbeing protocol, notification batching, deep focus routine | %100 Güvenli (Üretkenlik) |

---

## 2. DÖNÜŞÜM PSİKOLOJİSİ: İLK 75 SANİYELİK "OTOPİLOT YÜZLEŞMESİ"

Geleneksel abonelik uygulamaları kullanıcıya 25–30 adet öznel çoktan seçmeli soru sorup sonunda yapay bir yüzde ("%84 risk altındasınız") gösterir; rasyonel kullanıcılar bu kurguyu manipülatif bulur ve ödeme duvarında (paywall) uygulamayı terk eder. `ATENTIA`, dönüşümü **Davranışsal Öz-Kanıt (Behavioral Self-Evidence)** mekaniği üzerine kurar:

1. **0. Saniye — Gecikmeli Niyet Tohumu ([Chiossi et al., 2023](https://arxiv.org/abs/2302.03714)):** Kullanıcıya tek bir sade kural verilir: *"Üç mikro ölçüm bittiğinde alt düğmeye değil, sağ üstteki kare mühre dokunun."* Kullanıcı bunun ne kadar kolay olduğunu düşünür.
2. **4.–29. Saniye — Parmağın İstemdışı İhaneti ([Robertson et al., 1997](https://pubmed.ncbi.nlm.nih.gov/9204482/)):** Ritmik SART modülünde 22 adet `Go` uyaranı kullanıcının başparmağını mekanik bir kaydırma/dokunma ritmine sokar. Ekranda `3` (`No-Go`) belirdiği anda kullanıcı rakamı görür, durması gerektiğini bilir ama **başparmağı ekrana çoktan dokunmuştur**. Bu milisaniyelik *Commission Error* anı, kullanıcının kendi motor otopilotunu bizzat yakaladığı ilk sarsıcı farkındalık anıdır.
3. **29.–54. Saniye — Görünmez Mikro-Kopuşlar ([Basner et al., 2011](https://pubmed.ncbi.nlm.nih.gov/22025811/)):** PVT-B sırasında kullanıcı tepki verdiğini sanırken, bazı denemelerde milisaniye sayacının `260 ms` yerine `440 ms` veya `520 ms` seviyesine fırladığını çıplak gözle görür.
4. **54.–79. Saniye — Kural Geçişi Sürtünmesi ([Monsell, 2003](https://pubmed.ncbi.nlm.nih.gov/12639695/)):** Tek/Çift kuralından Düşük/Yüksek kuralına geçildiği anda yaşadığı zihinsel takılma (*Attention Residue*), çoklu görev yanılsamasını yıkar.
5. **79. Saniye — Prospektif Bellek Doğrulama Kapısı:** Üç test biter bitmez ekranda yüksek kontrastlı bir alt buton (*"Analizi Oluştur"*) ve sağ üstte sessiz kare mühür (`[■]`) belirir. Kısa video bağlam geçişlerine alışmış kullanıcıların büyük bölümü 0. saniyedeki kuralı unutarak doğrudan alt butona basar veya uzun bir tereddüt gecikmesi yaşar.
6. **Etik Şeffaflık Paywall'u:** Ödeme ekranında kullanıcıya uydurma bir korku skoru değil; az önce bizzat ürettiği **Ham Medyan Tepki Süresi**, **SART Otopilot Hata Sayısı** ve **Prospektif Bellek Niyet Sonucu** ücretsiz ve açık olarak gösterilir. Kullanıcı; bu ham verilerin donanımdan arındırılmış derin analizini (*Ex-Gaussian $\tau$, EZ-Diffusion dürtüsellik haritası, yaş persentili*), **21 Günlük Kişisel Rehabilitasyon Protokolünü**, **4 Etkileşimli Okülomotor Egzersizi** ve **Haftalık $RCI$ Gelişim Takibini** açmak için yüksek güvenle abone olur.

---

## 3. ÇİFT MAĞAZA ONAY KALKANI (APPLE GUIDELINE 1.4.1 / 3.1.2 & GOOGLE PLAY MEDICAL POLICY)

[Apple App Store Review Guidelines Bölüm 1.4.1 (Physical Harm — Medical/Health)](https://developer.apple.com/app-store/review/guidelines/) ve [Google Play Health Content and Services Politikası](https://support.google.com/googleplay/android-developer/answer/16679511?hl=en), düzenleyici kurum onayı (FDA / CE Sınıf IIa Tıbbi Cihaz sertifikası) bulunmayan uygulamaların tıbbi teşhis koymasını, nörotransmitter düzeyi ölçtüğünü iddia etmesini veya hastalık adı kullanarak tarama yapmasını kesin biçimde reddeder.

### 3.1 Yasaklı Tıbbi/Popüler İfadeler vs. Onaylı Psikofiziksel Terimler Matrisi (15 Kural)

Kod tabanında, dil dosyalarında (`tr.ts`, `en.ts`), mağaza açıklamalarında ve paylaşılabilir 9:16 Klinik Fiş üzerinde sol sütundaki ifadelerin kullanımı **kesinlikle yasaktır**; yalnızca sağ sütundaki doğrulanabilir psikofiziksel karşılıklar kullanılır:

| # | KESİNLİKLE YASAKLI İFADE (Red Sebebi) | ONAYLI KLİNİK / PSİKOFİZİKSEL KARŞILIK (TR) | ONAYLI KLİNİK / PSİKOFİZİKSEL KARŞILIK (EN) | Mağaza Politika Dayanağı |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Dopamin tükendi / Dopamin seviyesi %X | Değişken Ödül Maruziyeti Oranı (%) | Variable-Reward Exposure Ratio (%) | Nörokimyasal biyobelirteç iddiası yasağı (Apple 1.4.1) |
| 2 | Dopamin Detoksu / Reseptör Sıfırlama | Uyaran Yoğunluğu Azaltımı & Davranışsal Sürtünme | Stimulus Density Reduction & Behavioral Friction | Kanıtlanmamış fizyolojik detoks iddiası yasağı |
| 3 | DEHB Testi / ADHD Taraması / DEHB Riski | Sürdürülebilir Dikkat ve Yanıt İnhibisyonu Ölçümü | Sustained Attention & Response Inhibition Assessment | Tıbbi/psikiyatrik tanı iddiası yasağı (Play Medical Policy) |
| 4 | Beyin Çürümesi (Brainrot) Skoru | Bilişsel Bütünlük İndeksi (0–100) | Cognitive Integrity Index (0–100) | Popüler sözde-bilim ve nörodejenerasyon iması yasağı |
| 5 | Beyin Hasarı / Prefrontal Korteks Küçülmesi | Yürütücü Kontrol ve Kural Geçiş Gecikmesi | Executive Control & Task-Switch Latency | Nörogörüntüleme olmadan anatomik hasar iddiası yasağı |
| 6 | Klinik Reçete / Tıbbi Tedavi Planı | 21 Günlük Davranışsal & Okülomotor Antrenman Protokolü | 21-Day Behavioral & Oculomotor Training Protocol | Yalnızca hekimlerin reçete düzenleyebilmesi kuralı |
| 7 | Patolojik Bozukluk / Anormal Değer | Yaş Referans Aralığı Dışı Sapma | Out-of-Reference Percentile Deviation | Klinik patoloji etiketlemesi yasağı |
| 8 | Teşhis Raporu / Nörolojik Tanı Fişi | Psikofiziksel Ölçüm Özeti (Klinik Fiş / Lab Slip) | Psychophysical Telemetry Slip (Lab Slip) | Sahte tıbbi laboratuvar raporu yanıltmacası yasağı |
| 9 | Bağımlılık Tedavisi / Dijital Rehabilitasyon Kliniği | Dijital Öz-Düzenleme ve Bilişsel Kondisyon Protokolü | Digital Self-Regulation & Cognitive Conditioning | Klinik bağımlılık tedavisi iddiası yasağı |
| 10 | Dikkat Eksikliği Hastasısınız | Yüksek Yanıt Değişkenliği ve Otopilot Eğilimi Gözlendi | Elevated Response Variability & Autopilot Tendency | Kullanıcıya hastalık atfetme yasağı |
| 11 | Sinir Sistemi İyileşmesi Garantisi | Haftalık Güvenilir Değişim İndeksi ($RCI$) Takibi | Weekly Reliable Change Index ($RCI$) Tracking | Kesin sağlık/tedavi sonucu vaat etme yasağı (Apple 2.3) |
| 12 | Odaklanma Yaşınız 65 / Beyin Yaşınız X | Yaş Grubunuza Göre Persentil Sıralaması ($P_{xx}$) | Age-Bracket Normative Percentile ($P_{xx}$) | Doğrulanmamış biyolojik yaş iddiası yasağı |
| 13 | Zihin Boşalması / Demans Belirtisi | Ex-Gaussian $\tau$ (Sağ Kuyruk Dikkat Kopuşu, ms) | Ex-Gaussian $\tau$ (Right-Tail Attentional Lapse, ms) | Nörobilişsel hastalık korkusu yaratma yasağı |
| 14 | Odak İlacı Etkisi / Dijital Terapi | Kanıta Dayalı Okülomotor ve Çevresel Sürtünme Egzersizi | Evidence-Informed Oculomotor & Friction Exercise | Dijital terapötik (DTx) ruhsatı gerektiren ifade yasağı |
| 15 | Vagus Siniri Stimülasyonu (Tıbbi VNS) | Otonomik Solunum Kalibrasyonu (4-2-6 sn Rezonans) | Paced Resonance Breathing Calibration (4-2-6 s) | İmplante/elektriksel tıbbi cihaz (VNS) karışıklığı önlemi |

---

## 4. UYGULAMA İÇİ "METODOLOJİ VE AKADEMİK KAYNAKÇA" EKRANI İÇERİĞİ

[Apple App Review Guideline 1.4.1](https://developer.apple.com/app-store/review/guidelines/), sağlık ve bilişsel ölçüm kategorisindeki uygulamaların hesaplama metodolojisini ve hakemli bilimsel dayanaklarını uygulama içinde açıkça sunmasını şart koşar. Karşılama ekranından, Rapor ekranından ve Ayarlar ekranından erişilen `MethodologyModal` / `MethodologyScreen` içinde aşağıdaki **hakemli makalelerin tamamı** tıklanabilir resmi bağlantılarıyla (`@capacitor/browser` veya harici güvenli bağlantı olarak) yer alır:

### 4.1 Zorunlu Hakemli Akademik Kaynakça Listesi
1. **Prospektif Bellek ve Kısa Video Bağlam Geçişleri:**
   Chiossi, F., Haliburton, L., Ou, C., Butz, A. M., & Schmidt, A. (2023). *Short-Form Videos Degrade Our Capacity to Retain Intentions: Effect of Context Switching on Prospective Memory*. Proceedings of the 2023 CHI Conference on Human Factors in Computing Systems (CHI '23). [https://arxiv.org/abs/2302.03714](https://arxiv.org/abs/2302.03714)
2. **Sürdürülebilir Dikkat ve Motor İnhibisyon (SART):**
   Robertson, I. H., Manly, T., Andrade, J., Baddeley, B. T., & Yiend, J. (1997). *'Oops!': Performance correlates of everyday attentional failures in traumatic brain injured and normal subjects*. Neuropsychologia, 35(6), 747–758. [https://pubmed.ncbi.nlm.nih.gov/9204482/](https://pubmed.ncbi.nlm.nih.gov/9204482/)
3. **Hata Sonrası Yavaşlama (Post-Error Slowing) ve Öz-İzleme:**
   Rabbitt, P. M. A. (1966). *Errors and error correction in choice-response tasks*. Journal of Experimental Psychology, 71(2), 264–272. [https://pubmed.ncbi.nlm.nih.gov/5948188/](https://pubmed.ncbi.nlm.nih.gov/5948188/)
4. **Kısa Psikomotor Vijilans Testi (PVT-B) ve Mikro-Kopuş Eşikleri:**
   Basner, M., Mollicone, D., & Dinges, D. F. (2011). *Validity and sensitivity of a brief psychomotor vigilance test (PVT-B) to total and partial sleep deprivation*. Acta Astronautica, 69(11–12), 949–959. [https://pubmed.ncbi.nlm.nih.gov/22025811/](https://pubmed.ncbi.nlm.nih.gov/22025811/)
5. **Kural Geçiş Maliyeti (Task-Switching Cost):**
   Monsell, S. (2003). *Task switching*. Trends in Cognitive Sciences, 7(3), 134–140. [https://pubmed.ncbi.nlm.nih.gov/12639695/](https://pubmed.ncbi.nlm.nih.gov/12639695/)
6. **Medya Çoklu Görevlilerinde Bilişsel Kontrol:**
   Ophir, E., Nass, C., & Wagner, A. D. (2009). *Cognitive control in media multitaskers*. Proceedings of the National Academy of Sciences (PNAS), 106(37), 15583–15587. [https://www.pnas.org/doi/10.1073/pnas.0903620106](https://www.pnas.org/doi/10.1073/pnas.0903620106)
7. **Dikkat Tortusu (Attention Residue):**
   Leroy, S. (2009). *Why is it so hard to do my work? The challenge of attention residue when switching between work tasks*. Organizational Behavior and Human Decision Processes, 109(2), 168–181. [https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html](https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html)
8. **Tepki Süresi Dağılım İstatistikleri:**
   Ratcliff, R. (1979). *Group reaction time distributions and an analysis of distribution statistics*. Psychological Bulletin, 86(3), 446–461. [https://pubmed.ncbi.nlm.nih.gov/451109/](https://pubmed.ncbi.nlm.nih.gov/451109/)
9. **Ex-Gaussian ($\mu, \sigma, \tau$) Ayrıştırması ve Dikkat Kopuşları:**
   Leth-Steensen, C., King Elbaz, Z., & Douglas, V. I. (2000). *Mean response times, variability, and skew in the responding of ADHD children: a response time distributional approach*. Acta Psychologica, 104(2), 167–190. [https://pubmed.ncbi.nlm.nih.gov/10900704/](https://pubmed.ncbi.nlm.nih.gov/10900704/)
10. **EZ-Diffusion Karar Modeli ($v, a, T_{er}$):**
    Wagenmakers, E.-J., van der Maas, H. L. J., & Grasman, R. P. P. P. (2007). *An EZ-diffusion model for response time and accuracy*. Psychonomic Bulletin & Review, 14(1), 3–22. [https://pubmed.ncbi.nlm.nih.gov/17546727/](https://pubmed.ncbi.nlm.nih.gov/17546727/)
11. **Uygulama Açılış Sürtünmesi ve Öz-Dürtme (Self-Nudging):**
    Grüning, D. J., Riedel, F., & Lorenz-Spreen, P. (2023). *Directing smartphone use through the self-nudge app one sec*. Proceedings of the National Academy of Sciences (PNAS), 120(8), e2213114120. [https://www.pnas.org/doi/10.1073/pnas.2213114120](https://www.pnas.org/doi/10.1073/pnas.2213114120)
12. **Akıllı Telefonun Fiziksel Varlığı ve Bilişsel Kapasite:**
    Ward, A. F., Duke, K., Gneezy, A., & Bos, M. W. (2017). *Brain Drain: The Mere Presence of One's Own Smartphone Reduces Available Cognitive Capacity*. Journal of the Association for Consumer Research, 2(2), 140–154. [https://www.journals.uchicago.edu/doi/full/10.1086/691462](https://www.journals.uchicago.edu/doi/full/10.1086/691462)
13. **Bildirim Gruplama (Notification Batching):**
    Fitz, N., Kushlev, K., Jagannathan, R., Lewis, T., Paliwal, D., & Ariely, D. (2019). *Batching smartphone notifications can improve well-being*. Computers in Human Behavior, 101, 84–94. [https://scholars.duke.edu/display/pub1402953](https://scholars.duke.edu/display/pub1402953)
14. **Gri Tonlama (Grayscale) Müdahalesi:**
    Holte, A. J., & Ferraro, F. R. (2020). *True colors: Grayscale setting reduces screen time in college students*. The Social Science Journal, 60(2), 274–290. [https://www.tandfonline.com/doi/abs/10.1080/03623319.2020.1737461](https://www.tandfonline.com/doi/abs/10.1080/03623319.2020.1737461)
15. **Güvenilir Değişim İndeksi ($RCI$):**
    Jacobson, N. S., & Truax, P. (1991). *Clinical significance: A statistical approach to defining meaningful change in psychotherapy research*. Journal of Consulting and Clinical Psychology, 59(1), 12–19. [https://pubmed.ncbi.nlm.nih.gov/2002127/](https://pubmed.ncbi.nlm.nih.gov/2002127/)
16. **Web ve Dokunmatik Ekran Kronometri Doğrulaması:**
    Bridges, D., Pitiot, A., MacAskill, M. R., & Peirce, J. W. (2020). *The timing mega-study: comparing a range of experiment generators, both lab-based and online*. PeerJ, 8, e9414. [https://pubmed.ncbi.nlm.nih.gov/33005482/](https://pubmed.ncbi.nlm.nih.gov/33005482/)
17. **Okülomotor Sabitleme (Quiet Eye) & Anti-Sakkad & Çalışma Belleği & Rezonans Solunum:**
    - Vickers, J. N. (1996). *Visual control when aiming at a far target*. JEP: Human Perception and Performance, 22(2), 342–354. [https://pubmed.ncbi.nlm.nih.gov/8934848/](https://pubmed.ncbi.nlm.nih.gov/8934848/)
    - Munoz, D. P., & Everling, S. (2004). *Look away: the anti-saccade task and the voluntary control of eye movement*. Nature Reviews Neuroscience, 5(3), 218–228. [https://pubmed.ncbi.nlm.nih.gov/14976521/](https://pubmed.ncbi.nlm.nih.gov/14976521/)
    - Jaeggi, S. M., Buschkuehl, M., Jonides, J., & Perrig, W. J. (2008). *Improving fluid intelligence with training on working memory*. PNAS, 105(19), 6829–6833. [https://pubmed.ncbi.nlm.nih.gov/18443283/](https://pubmed.ncbi.nlm.nih.gov/18443283/)
    - Lehrer, P. M., Vaschillo, E., & Vaschillo, B. (2000). *Resonant frequency biofeedback training to increase cardiac variability*. Applied Psychophysiology and Biofeedback, 25(3), 177–191. [https://pubmed.ncbi.nlm.nih.gov/10999236/](https://pubmed.ncbi.nlm.nih.gov/10999236/)

### 4.2 Uygulama İçi Yasal Feragatname Metinleri (TR & EN)

- **Türkçe (`legal.medicalDisclaimer`):**
  > **Tıbbi Olmayan Kullanım Bildirimi:** ATENTIA; bilişsel psikofizik prensiplerine dayanan bir öz-izleme, farkındalık ve dijital alışkanlık düzenleme yazılımıdır. Tıbbi bir cihaz değildir. Uygulama içerisinde sunulan Bilişsel Bütünlük İndeksi, Ex-Gaussian, EZ-Diffusion ve RCI metrikleri herhangi bir nörolojik, psikiyatrik veya gelişimsel durumun (Dikkat Eksikliği ve Hiperaktivite Bozukluğu dahil) klinik tanısı, taraması veya tedavisi amacıyla kullanılamaz. Sağlık durumunuzla ilgili her türlü soru veya karar için lütfen yetkili bir tıp doktoruna başvurunuz.

- **İngilizce (`legal.medicalDisclaimer`):**
  > **Non-Medical Use Disclaimer:** ATENTIA is a cognitive self-monitoring, educational awareness, and digital habit regulation software grounded in experimental psychophysics. It is not a medical device. None of the metrics provided—including the Cognitive Integrity Index, Ex-Gaussian parameters, EZ-Diffusion estimates, or RCI scores—constitute clinical screening, medical advice, diagnosis, or treatment for any psychiatric, neurological, or developmental disorder (including ADHD). Always seek the advice of a qualified physician or healthcare provider regarding any medical condition.

---

## 5. MAĞAZA VERİ GÜVENLİĞİ VE GİZLİLİK BEYANLARI (BİREBİR FORM YANITLARI)

### 5.1 Apple App Store Connect — Privacy Nutrition Labels ([App Privacy](https://developer.apple.com/app-store/review/guidelines/))
Uygulamada kullanıcı hesabı açma zorunluluğu (e-posta/telefon kaydı), reklam SDK'sı veya üçüncü taraf izleyici (IDFA / ATT) **bulunmamaktadır**:

| Veri Kategorisi | Toplanıyor mu? | Kullanıcı Kimliğiyle İlişkilendiriliyor mu? (Linked to User) | Takip İçin Kullanılıyor mu? (Tracking) | Kullanım Amacı ve Teknik Açıklama |
| :--- | :--- | :--- | :--- | :--- |
| **Purchases (Satın Alımlar)** | **EVET (Yes)** | **HAYIR (No)** | **HAYIR (No)** | Yalnızca `@revenuecat/purchases-capacitor` üzerinden anonim `$RCAnonymousID` ile abonelik hak doğrulaması (*App Functionality*). |
| **Photos or Videos (Fotoğraflar)** | **HAYIR (No — Ephemeral)** | **HAYIR (No)** | **HAYIR (No)** | Kullanıcı isteğe bağlı Ekran Süresi görüntüsü seçtiğinde görüntü sunucu diskine kaydedilmez, kimlikle eşleştirilmez, RAM'de JSON'a çevrilip milisaniyeler içinde silinir (Apple Ephemeral Processing istisnası kapsamında; dilenirse şeffaflık adına *Not Linked / App Functionality* olarak işaretlenebilir). |
| **Health & Fitness / Sensitive Info** | **HAYIR (No)** | **HAYIR (No)** | **HAYIR (No)** | Tüm nöro-motor test verileri, 6 soruluk ölçek ve 21 günlük protokol kayıtları %100 cihaz içi `IndexedDB` (`Dexie.js`) üzerinde tutulur; hiçbir sunucuya gönderilmez. |
| **Identifiers / Usage Data / Diagnostics** | **HAYIR (No)** | **HAYIR (No)** | **HAYIR (No)** | Sıfır üçüncü taraf analitik, sıfır reklam kimliği, sıfır çapraz uygulama takibi (`NSPrivacyTracking = false`). |

### 5.2 Google Play Console — [Data Safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en) & [Health Apps Declaration](https://support.google.com/googleplay/android-developer/answer/16679511?hl=en)

#### A. Data Safety Formu Birebir Yanıtları
- **Does your app collect or share any of the required user data types?** -> **Yes** (Yalnızca anonim abonelik işlem kaydı için).
- **Is all of the user data collected by your app encrypted in transit?** -> **Yes** (TLS 1.3 HTTPS üzerinden RevenueCat ve isteğe bağlı Supabase Edge Function çağrısı).
- **Do you provide a way for users to request that their data is deleted?** -> **Yes — In-app local deletion + RevenueCat anonymous reset** (Ayarlar -> *"Tüm Verilerimi Kalıcı Olarak Sil"* butonu yerel `IndexedDB` ve `Preferences` kayıtlarını anında imha eder; bulutta kişisel veri tutulmaz).
- **Financial Info -> Purchase history:**
  - *Collected:* **Yes** | *Shared:* **No** | *Processed ephemerally:* **No** | *Required or Optional:* **Required (for paid subscription features)** | *Purpose:* **App functionality**.
- **Photos and videos -> Photos (Optional Screen Time / Digital Wellbeing Screenshot):**
  - *Collected:* **Yes (or Ephemeral)** -> *Processed ephemerally:* **Yes** (Sunucu belleğinde anlık OCR yapılıp diske yazılmadan silindiği için Google Play Data Safety politikasına göre kullanıcılara veri saklanmadığı garanti edilir) | *Shared:* **No** | *Required or Optional:* **Optional** (Manuel giriş tam alternatiftir).

#### B. Google Play Console "Health Apps" Politika Beyanı (`POLICY_DECLARATION_ID_HEALTH`)
- **Kategori Seçimi:** `Mental and Behavioral Health` & `Fitness and Wellness` (Klinik olmayan bilişsel farkındalık, stres/solunum regülasyonu ve dijital denge).
- **Medical Device Soru Yanıtı:** *"Does your app have medical device features or claim to diagnose, cure, mitigate, treat, or prevent a disease or condition?"* -> **NO**.
- **Health Connect Erişimi:** **NO** (`android.permission.health.*` izinlerinin hiçbiri istenmez; gereksiz izin incelemesi tetiklenmez).
