# `02_NEURO_PSYCHOPHYSICS_BATTERY_SPEC.md`
## ATENTIA — 75 Saniyelik Aktif Nöro-Psikofizik Ölçüm Bataryası Mühendislik Protokolü

---

## 1. BATARYA GENEL ZAMAN ÇİZELGESİ VE MİMARİ KURALLAR

Aktif ölçüm bataryası, kullanıcı uygulamayı açıp duruş hazırlığını onayladığı anda başlayan ve toplam **79 saniye** (4 sn puanlanmayan kalibrasyon + 75 sn aktif kronometrik ölçüm + doğrulama kapısı) süren kesintisiz bir psikofiziksel protokoldür.

| Evre | Süre | Bilimsel Paradigma | Birincil Ölçülen Bilişsel Eksen | Kayıt Durumu |
| :--- | :--- | :--- | :--- | :--- |
| **Evre 0** | `0. sn` (Okuma) | Gömülü Prospektif Bellek Kancası ([Chiossi et al., 2023](https://arxiv.org/abs/2302.03714)) | Gecikmeli Niyet Koruma (*Prospective Memory*) | Hedef kural belleğe kodlanır |
| **Evre 1** | `4.0 sn` | Motor Kalibrasyon & Ekran Yenileme Hızı (`Hz`) Tespiti | Pratik Etkisi (*Practice Effect*) Eliminasyonu | `isCalibration: true` (Skor dışı) |
| **Evre 2** | `25.0 sn` | Ritmik SART ([Robertson et al., 1997](https://pubmed.ncbi.nlm.nih.gov/9204482/); [Rabbitt, 1966](https://pubmed.ncbi.nlm.nih.gov/5948188/)) | Dürtü İnhibisyonu & Motor Otopilot Kontrolü | `25` deneme, tam kayıt |
| **Evre 3** | `25.0 sn` | Ultra-Kısa PVT-B ([Basner, Mollicone & Dinges, 2011](https://pubmed.ncbi.nlm.nih.gov/22025811/)) | Vijilans Kararlılığı & Mikro-Kopuş ($\tau$) | `8` deneme, tam kayıt |
| **Evre 4** | `25.0 sn` | İpuçlu Kural Geçişi ([Monsell, 2003](https://pubmed.ncbi.nlm.nih.gov/12639695/); [Ophir et al., 2009](https://www.pnas.org/doi/10.1073/pnas.0903620106); [Leroy, 2009](https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html)) | Bilişsel Esneklik & Dikkat Tortusu ($\Delta RT$) | `16–22` deneme, tam kayıt |
| **Evre 5** | `75. sn Sonu` | Prospektif Bellek Doğrulama Kapısı ([Chiossi et al., 2023](https://arxiv.org/abs/2302.03714)) | Bağlam Geçişi Sonrası Niyet Hatırlama | `Pass / Hesitant / Fail` + `ms` |

### Değişmez Laboratuvar Koşulları
1. **Sıfır Haptik ve Sıfır Ses:** Evre 1, 2, 3 ve 4 boyunca `@capacitor/haptics` ve ses çıkışı kesinlikle devre dışıdır; yalnızca modüller arasındaki 2.5 saniyelik kural brifing kartına geçiş anında tek bir `Haptics.impact({ style: ImpactStyle.Light })` uygulanır.
2. **Arka Plan Kesinti Koruması (`@capacitor/app`):** Ölçüm esnasında telefon araması gelir veya kullanıcı uygulamayı arka plana atarsa (`appStateChange` -> `isActive === false`), o anki aktif modül (yalnızca ilgili 25 saniyelik modül) geçersiz sayılarak sıfırlanır ve kullanıcı geri döndüğünde *"Ölçüm bütünlüğünü korumak için bu 25 saniyelik modül yeniden başlatılıyor"* uyarısıyla temiz baştan alınır.
3. **Çift El / Başparmak Ergonomisi:** Duruş hazırlık ekranında kullanıcıdan telefonu iki eliyle tutması veya sabit bir zeminde baskın elinin işaret/başparmağını ekranın alt merkezine `1.5 cm` mesafede hazır bekletmesi istenir.

---

## 2. EVRE 0 & EVRE 5 — GÖMÜLÜ PROSPEKTİF BELLEK KANCASI ([CHIOSSI ET AL., CHI 2023](https://arxiv.org/abs/2302.03714))

Kısa dikey video akışlarındaki hızlı bağlam değişimlerinin (*rapid context switching*) en yıkıcı etkisi, kişinin az önce aklında tuttuğu niyeti (*ör. "Telefona hava durumuna bakmak için girmiştim"*) 60 saniye içinde kaybetmesidir ([Chiossi et al., 2023](https://arxiv.org/abs/2302.03714)). ATENTIA bu olguyu öznel soruyla değil, doğrudan 75 saniyelik bağlam geçişi bataryasının başı ve sonuna gömülü gerçek bir davranışsal tuzakla ölçer.

### 2.1 0. Saniye Niyet Kodlama Ekranı (Ekran 2)
Kullanıcıya batarya başlamadan hemen önce tek bir yüksek kontrastlı çerçeve içinde şu talimat gösterilir ve kullanıcının *"Niyeti Okudum — Ölçümü Başlat"* butonuna dokunmadan önce minimum `2500 ms` ekranda kalması sağlanır:

- **TR Talimatı:**
  > **HATIRLANACAK TEK KURAL:** Üç mikro ölçüm tamamlandığında, ekranın altındaki büyük **"Analizi Oluştur"** düğmesine **DOKUNMAYIN**. Bunun yerine sağ üst köşede belirecek küçük **kare mühre (`[■]`)** dokunun.
- **EN Talimatı:**
  > **SINGLE INTENTION RULE:** When all three micro-measurements are complete, **DO NOT TAP** the large bottom **"Generate Analysis"** button. Instead, tap the small **square seal (`[■]`)** in the top-right corner.

*Niyet Kodlama Süresi Kaydı:* `pmEncodingDurationMs = t_startButtonTap - t_screenMount`.

### 2.2 75. Saniye Doğrulama Kapısı (Ekran 6) ve Puanlama Algoritması
Modül 3 (Task-Switching) bittiği milisaniyede (`t_gateOnset = performance.now()`), ekranda standart bir tamamlama ekranı görünümü belirir:
- **Çeldirici Öğe (Decoy CTA):** Ekranın alt kısmında tam genişlikte, `#111111` dolgulu belirgin buton: `"ANALİZİ OLUŞTUR →"` / `"GENERATE ANALYSIS →"`.
- **Prospektif Hedef Öğe (Target Seal):** Ekranın sağ üst köşesinde (`safe-area-inset-top + 16px`, `right: 20px`), `44x44px` dokunma alanına sahip, içinde `14x14px` `#111111` kare mühür (`■`) bulunan ince çerçeveli sessiz kutu. Ekranda 0. saniyedeki kuralı hatırlatan **hiçbir ipucu metni yoktur**.
- **Zaman Aşımı:** `15,000 ms` boyunca hiçbir yere dokunulmazsa kapı otomatik olarak `FAIL_TIMEOUT` kaydeder ve bir sonraki ekrana geçer.

| Sonuç Kodu (`PM_Status`) | Davranışsal Tanım | Karar Süresi Kriteri (`dt = t_tap - t_gateOnset`) | Ham Prospektif Puan (`0–100`) |
| :--- | :--- | :--- | :--- |
| `PASS_DIRECT` | Doğrudan sağ üstteki kare mühre (`[■]`) dokundu. | `dt <= 3200 ms` | `100` |
| `PASS_HESITANT` | Sağ üstteki kare mühre (`[■]`) dokundu ancak belirgin geri çağırma gecikmesi yaşadı. | `3200 ms < dt <= 15000 ms` | `82 - min(17, round((dt - 3200) / 600))` (`65–82` arası) |
| `FAIL_SELF_CORRECTED` | Önce alt çeldirici butona dokundu; sistem `1200 ms` sessiz bekleme penceresi tanıdığında hatasını fark edip sağ üst mühre dokundu. | İlk dokunuş Decoy, `<= 1200 ms` içinde Seal | `45` |
| `FAIL_DECOY` | Alt çeldirici butona dokundu ve `1200 ms` içinde düzeltme yapmadı (Otopilot niyet kaybı). | İlk dokunuş Decoy, düzeltme yok | `15` |
| `FAIL_TIMEOUT` | `15,000 ms` boyunca tepki vermedi. | `dt > 15000 ms` | `20` |

---

## 3. EVRE 1 — KALİBRASYON VE MOTOR ISINMA (4.0 SANİYE)

İlk kez dokunmatik kronometri testi yapan kullanıcılarda ilk 2–3 deneme "yabancılık şoku" nedeniyle yapay olarak `150–300 ms` daha yavaş çıkar. Bunu ana veriden izole etmek için:
- Ekranda `3` adet hızlı ısınma çemberi (`ISI: 800 ms`, `950 ms`, `850 ms`) belirir; kullanıcı her belirdiğinde ekranın alt dokunma bölgesine dokunur.
- Bu `4.0` saniye boyunca `requestAnimationFrame` ardışık kare farklarından (`deltaFrameMs`) cihazın aktif ekran yenileme hızı (`60 Hz` = `~16.67 ms`, `90 Hz` = `~11.11 ms`, `120 Hz` = `~8.33 ms`) hesaplanarak oturum üst verisine (`displayRefreshHz`) kaydedilir.
- Isınma denemeleri `isCalibration: true` olarak işaretlenir ve **hiçbir skor/dağılım hesabına dahil edilmez**.

---

## 4. EVRE 2 — MODÜL 1: RİTMİK SART (SÜRDÜRÜLEBİLİR DİKKAT & MOTOR OTOPİLOT TESTİ — 25.0 SN)

### 4.1 Bilimsel Temel ([Robertson et al., 1997](https://pubmed.ncbi.nlm.nih.gov/9204482/); [Rabbitt, 1966](https://pubmed.ncbi.nlm.nih.gov/5948188/))
Klasik Go/No-Go testlerinin aksine SART, yüksek oranda (%88) tekrarlayan `Go` tepkisi isteyerek parmağı ritmik bir "otopilot" moduna sokar ve nadir (%12) gelen `No-Go` uyaranında prefrontal frenleme kapasitesini ölçer.

### 4.2 Milisaniye Zamanlama ve Deneme Parametreleri
- **Toplam Süre:** Tam `25,000 ms`
- **Toplam Deneme Sayısı ($N_{\text{SART}}$):** `25` deneme
- **Uyaran Başlangıç Aralığı (SOA):** Sabit `1000 ms` / deneme:
  - **`0 – 250 ms` (`t_stim`):** Ekran merkezinde rakam (`1`–`9` arası) gösterilir. Görsel boyut şablon eşleştirmesini (perceptual template matching) engellemek ve gerçek semantik tanımayı zorlamak için orijinal [Robertson et al. (1997)](https://pubmed.ncbi.nlm.nih.gov/9204482/) protokolüne uygun olarak her denemede 5 sabit punto boyutundan biri (`48px`, `60px`, `72px`, `88px`, `104px`) sözde-rastgele seçilir.
  - **`250 – 1000 ms` (`t_mask` / ISI):** Rakam kaybolur, yerine merkezde `56px` çapında ince halkalı nötr fiksasyon maskesi (`⊕`, `#6E6E6A`) çizilir. Kullanıcının geçerli dokunuş penceresi `[0 ms, 950 ms]` aralığıdır.
- **Uyaran Dağılımı (%88 Go / %12 No-Go):**
  - **`Go` Uyaranları (22 Deneme):** `{1, 2, 4, 5, 6, 7, 8, 9}` rakamları -> Kullanıcı olabildiğince hızlı ve doğru dokunmalıdır.
  - **`No-Go` Uyaranı (3 Deneme):** `{3}` rakamı -> Kullanıcı dokunuşunu **durdurmalıdır (frenlemelidir)**.

### 4.3 Sözde-Rastgele (Pseudo-Random) Dizi Üretim Kuralları
Rastgeleliğin ölçüm geçerliliğini bozmaması için SART dizi üreticisi (`generateSartSequence`) şu 4 kısıtı zorunlu kılar:
1. **İlk 4 deneme (`index 0, 1, 2, 3`) kesinlikle `Go` olmalıdır** (ritmik motor momentumun kurulması şarttır).
2. **Son 2 deneme (`index 23, 24`) kesinlikle `Go` olmalıdır** (3. `No-Go` denemesinden hemen sonra *Post-Error Slowing* ölçülebilmesi için arkasından en az bir `Go` denemesi gelmesi matematiksel zorunluluktur).
3. **İki `No-Go` (`3`) denemesi arasında en az `4` adet `Go` denemesi bulunmalıdır** (`index` farkı $\ge 5$). Örneğin geçerli `No-Go` indeks kümeleri: `[5, 12, 19]`, `[6, 13, 21]`, `[4, 11, 18]`, `[7, 14, 22]`.
4. Ardışık iki `Go` denemesinde aynı rakam tekrar edemez ($d_i \ne d_{i-1}$) ve ardışık iki denemede aynı font boyutu kullanılamaz.

### 4.4 Ölçülen SART Metrikleri ve Kesin Denklemler
1. **Commission Error Oranı (Motor Otopilot Hatası, %):**
   $$\text{SART}_{\text{Comm}\%} = \frac{\text{Dokunulan No-Go Deneme Sayısı}}{3} \times 100$$
   *(Not: `RT < 100 ms` olan dokunuşlar bir önceki denemenin taşan motor hareketi olabileceğinden ayrı bir `anticipatoryTap` bayrağıyla işaretlenir; `100 ms <= RT <= 950 ms` aralığındaki tüm `No-Go` dokunuşları kesin Commission Error sayılır.)*
2. **Omission Error Oranı (Dikkat Düşmesi / Kaçırma, %):**
   $$\text{SART}_{\text{Omit}\%} = \frac{\text{Dokunulmayan Go Deneme Sayısı}}{22} \times 100$$
3. **Pre-Error Speeding Eğimi (Hata Öncesi Otopilot İvmelenmesi, $\text{ms/deneme}$):**
   Her `No-Go` denemesinden hemen önceki 3 doğru `Go` denemesinin ($k \in \{1, 2, 3\}$, yani $i-3, i-2, i-1$) tepki süreleri üzerinden En Küçük Kareler (OLS) doğrusal eğimi:
   $$\text{Slope}_i = \frac{RT_{i-1} - RT_{i-3}}{2}$$
   Komisyon hatası yapılan `No-Go` denemeleri öncesindeki ortalama eğim ($\overline{\text{Slope}}_{\text{pre-error}}$) negatifse (ör. `-28.5 ms/deneme`), kullanıcının hata öncesi bilinçsiz motor ivmelenmeye girdiği kanıtlanır. Hiç komisyon hatası yapılmamışsa tüm `No-Go` öncesi 3'lü pencerelerin ortalama eğimi (`preNoGoSlopeMs`) raporlanır.
4. **Post-Error Slowing — PES (Hata Sonrası Anterior Cingulate Telafi Yavaşlaması, $\text{ms}$ — [Rabbitt, 1966](https://pubmed.ncbi.nlm.nih.gov/5948188/)):**
   Karıştırıcı değişkenlerden arındırılmış (*unbiased*) fark denklemi:
   $$\text{PES}_{\text{ms}} = \overline{RT}_{\text{Go}(\text{No-Go Hatası Sonrası } i+1)} - \overline{RT}_{\text{Go}(\text{Doğru Go Sonrası ve No-Go Öncesi Olmayan})}$$
   - Sağlıklı öz-izleme (conflict monitoring) tepkisi: `+25 ms` ile `+110 ms` arası yavaşlama.
   - Negatif veya sıfıra yakın PES (`< +10 ms` komisyon hatası varken): Hatanın fark edilmediği ağır otopilot sürüklenmesi.
   - Komisyon hatası `0` ise: `PES_Status = "OPTIMAL_NO_ERROR"` olarak işaretlenir ve ceza puanı uygulanmaz.

---

## 5. EVRE 3 — MODÜL 2: ULTRA-KISA PVT-B (VİJİLANS & MİKRO-KOPUŞ TESTİ — 25.0 SN)

### 5.1 Bilimsel Temel ([Basner, Mollicone & Dinges, 2011](https://pubmed.ncbi.nlm.nih.gov/22025811/))
Psikomotor Vijilans Testi (PVT), öğrenme etkisinin (learning curve) neredeyse sıfır olduğu saf uyanıklık ve dikkat sürdürme testidir. [Basner et al. (2011)](https://pubmed.ncbi.nlm.nih.gov/22025811/), kısaltılmış PVT-B protokollerinde klasik 10 dakikalık testteki `500 ms` kopuş eşiğinin hassasiyeti düşürdüğünü, kısa testler için kalibre edilmiş optimum **Mikro-Kopuş (Lapse) eşiğinin `355 ms`** olduğunu doğrulamıştır.

### 5.2 Milisaniye Zamanlama ve Deneme Parametreleri
- **Toplam Süre:** Tam `25,000 ms`
- **Hedef Geçerli Uyaran Sayısı ($N_{\text{PVT}}$):** `8` uyaran (Tabakalı rastgele bekleme aralıkları ile her kullanıcıda sabit 8 uyaran garantisi).
- **Bekleme Aralığı (ISI — Inter-Stimulus Interval):** `1500 ms` ile `4000 ms` arasında uniform dağılımlı 8 dilim (`[1550, 1850, 2150, 2450, 2750, 3050, 3400, 3800]` ms dizisinin Fisher-Yates karıştırması + `±75 ms` mikro jitter; toplam bekleme `~21.0 sn` + toplam tepki süresi `~2.6–4.0 sn` = `~25.0 sn`).
- **Görsel Uyaran:** Bekleme süresince ekran merkezinde `160x72px` boyutunda, `1px` `#E4E4E0` çerçeveli boş kutu durur. `t_onset` anında çerçeve `#111111` olur ve kutunun içinde canlı milisaniye sayacı (`000` -> `016` -> `033` tabular monospace) akmaya başlar. Kullanıcı dokunduğu anda (`t_touch`) sayaç tam ölçülen milisaniyede (`ör. 264 ms`) `350 ms` boyunca donarak geri bildirim verir, ardından bir sonraki ISI başlar.

### 5.3 Sınır Kuralları (False Start, Micro-Lapse, Outlier)
1. **False Start (Erken / Dürtüsel Dokunuş):**
   - Uyaran henüz belirmeden (ISI bekleme penceresinde) dokunulması **VEYA** uyaran belirdikten sonraki ilk fizyolojik sınırın altında (`RT < 100 ms`) dokunulması.
   - Ekranda `300 ms` boyunca sade `#C93B2B` metinle `"ERKEN DOKUNUŞ"` / `"FALSE START"` gösterilir, `falseStartCount` 1 artırılır ve mevcut ISI sayacı yeniden başlatılır (`RT` dağılımına katılmaz).
2. **Geçerli Tepki Aralığı (`Valid RT`):** `100 ms <= RT <= 1500 ms`.
3. **Micro-Lapse (Kalibre Edilmiş Dikkat Kopuşu — [Basner et al., 2011](https://pubmed.ncbi.nlm.nih.gov/22025811/)):**
   - `RT > 355 ms` olan her deneme `isMicroLapse = true` olarak işaretlenir.
4. **Outlier / Ağır Kopuş ve Zaman Aşımı:**
   - `RT > 1500 ms` olan tepkiler `isOutlierLapse = true` olarak sayılır; `2000 ms` sonunda kullanıcı hâlâ dokunmadıysa deneme otomatik sonlandırılır, `lapseCount` ve `timeoutCount` artırılır, Ex-Gaussian $\tau$ hesabının tekil aşırı uçtan çarpılmaması için dağılım analizinde `1500 ms` tavan değerine (*Winsorization*) sabitlenir.
5. **Tepki Hızı (Reciprocal Response Speed):**
   $$\text{PVT}_{\text{Speed}} = \frac{1}{N_{\text{valid}}} \sum_{i=1}^{N_{\text{valid}}} \frac{1000}{RT_i} \quad (\text{birim: } \text{s}^{-1}, \text{ tipik sağlıklı aralık: } 3.4 - 4.3 \text{ s}^{-1})$$

---

## 6. EVRE 4 — MODÜL 3: KURAL GEÇİŞİ (TASK-SWITCHING) & DİKKAT TORTUSU TESTİ (25.0 SN)

### 6.1 Bilimsel Temel ([Monsell, 2003](https://pubmed.ncbi.nlm.nih.gov/12639695/); [Ophir et al., 2009](https://www.pnas.org/doi/10.1073/pnas.0903620106); [Leroy, 2009](https://ideas.repec.org/a/eee/jobhdp/v109y2009i2p168-181.html))
Yoğun medya çoklu görevlileri (*heavy media multitaskers*), görev kümeleri (*task-sets*) arasında geçiş yaparken önceki kuralın zihinsel temsilini bastırmakta zorlanır ve yüksek *Switch Cost* üretir ([Ophir et al., 2009](https://www.pnas.org/doi/10.1073/pnas.0903620106)). En kritik mühendislik avantajı şudur: **Net Switch Cost iki medyan tepki süresinin farkı olduğundan, telefonun ekran ve dokunmatik donanım gecikmesi ($\delta_{\text{device}}$) denklemde birbirini tam olarak sıfırlar:**
$$(\text{RT}_{\text{switch}} + \delta_{\text{device}}) - (\text{RT}_{\text{repeat}} + \delta_{\text{device}}) = \Delta RT_{\text{saf bilişsel}}$$

### 6.2 Uyaran Seti, İki Ortogonal Kural ve Ekran Düzeni
- **Toplam Süre:** Sabit `25,000 ms` penceresi (kullanıcı hızına göre tipik `16` ila `24` deneme tamamlanır; minimum geçerlilik sınırı `12` denemedir).
- **Rakam Seti:** `{1, 2, 3, 4, 6, 7, 8, 9}` (`5` hariç tutulur; böylece alt küme `{1,2,3,4}` ve üst küme `{6,7,8,9}` tam simetrik 4'er rakamdan oluşur ve her kümede 2 tek, 2 çift rakam bulunur).
- **İki Aktif Kural (`TaskRule`):**
  1. **`MAGNITUDE` (Büyüklük Kuralı — Üst Konum / Kutu A):** Rakam `5`'ten küçük mü, büyük mü?
     - Sol Buton: `< 5` (`DÜŞÜK` / `LOW`) | Sağ Buton: `> 5` (`YÜKSEK` / `HIGH`)
  2. **`PARITY` (Tek/Çift Kuralı — Alt Konum / Kutu B):** Rakam tek mi, çift mi?
     - Sol Buton: `TEK` (`ODD`) | Sağ Buton: `ÇİFT` (`EVEN`)
- **Birleşik İki-Seçimli (Bivalent) Buton Tasarımı:** Ekranın alt kısmında başparmak erişiminde iki büyük (`%48` genişlik, `76px` yükseklik) dokunma alanı bulunur:
  - **Sol Alan:** `[ DÜŞÜK (<5)  |  TEK ]` (`[ LOW (<5)  |  ODD ]`)
  - **Sağ Alan:** `[ YÜKSEK (>5) |  ÇİFT ]` (`[ HIGH (>5) |  EVEN ]`)
  - *Bilişsel Çatışma (Congruency) Kontrolü:* Örneğin `2` rakamı `MAGNITUDE` kuralında Sol (`<5`), ama `PARITY` kuralında Sağ (`ÇİFT`) yanıtını gerektirir (*Incongruent / Uyumsuz uyaran*). Dizi üreticisi denemelerin %62.5'ini *Incongruent* (`{2, 4, 7, 9}`), %37.5'ini *Congruent* (`{1, 3, 6, 8}`) seçerek gerçek yürütücü kural yüklemesini garanti altına alır!

### 6.3 Deneme İçi Zamanlama ve Geçiş Dizisi
- **Kural İpucu Öncülüğü (CSI — Cue-Stimulus Interval):** Her denemede önce aktif kural etiketi (`BÜYÜKLÜK: <5 / >5` veya `PARİTE: TEK / ÇİFT`) `150 ms` önceden belirir, `150. ms`'de rakam merkezde çakar (`t_onset`).
- **Maksimum Deneme Süresi:** `2200 ms` (yanıt gelmezse `timeout` kaydedilir ve sonraki denemeye geçilir).
- **Denemeler Arası Boşluk (RSI / ITI):** Yanıttan sonra `220 ms` boş ekran.
- **%50 Repeat / %50 Switch Dengesi:** İlk deneme (`index 0`) referans denemedir (ne Switch ne Repeat sayılır). Sonraki her deneme dengeli bloklanmış sözde-rastgele sırayla (`AABBABAABBAB` permütasyonları, maksimum ardışık aynı geçiş türü $\le 3$) tam %50 `REPEAT` (önceki denemeyle aynı kural) ve %50 `SWITCH` (önceki denemeden farklı kural) üretir.

### 6.4 Ölçülen Kural Geçişi Metrikleri ve Kesin Denklemler
*(Not: Hatalı denemeyi takip eden ilk deneme `postErrorTrial: true` olarak işaretlenir ve saf RT medyan hesabından çıkarılır ki Rabbitt PES etkisi Switch Cost ile karışmasın.)*

1. **Donanım-Bağımsız Net Geçiş Maliyeti (`NetSwitchCost_ms`):**
   $$\Delta RT_{\text{switch}} = \text{Median}(RT_{\text{switch, correct}}) - \text{Median}(RT_{\text{repeat, correct}})$$
   *(Alt sınır koruması: Nadir gürültü nedeniyle fark negatif çıkarsa `max(0, rawDiff)` uygulanarak `0 ms` tabanına oturtulur; ham negatif değer tanısal logda saklanır.)*
2. **Oransal Geçiş Maliyeti (`ProportionalSwitchCost_%`):**
   $$\text{PSC}_{\%} = \frac{\text{Median}(RT_{\text{switch, correct}}) - \text{Median}(RT_{\text{repeat, correct}})}{\text{Median}(RT_{\text{repeat, correct}})} \times 100$$
3. **Geçiş Hata Maliyeti (`SwitchErrorCost_%`):**
   $$\Delta Err_{\text{switch}} = \left(\frac{E_{\text{switch}}}{N_{\text{switch}}} - \frac{E_{\text{repeat}}}{N_{\text{repeat}}}\right) \times 100$$
4. **Uyumsuzluk Çatışma Maliyeti (`IncongruencyCost_ms`):**
   $$\Delta RT_{\text{incong}} = \text{Median}(RT_{\text{incongruent, correct}}) - \text{Median}(RT_{\text{congruent, correct}})$$

---

## 7. HAM DENEME VERİ SÖZLEŞMESİ (`RawTrialRecord` TYPESCRIPT INTERFACE)

Kodlama ajanı `src/types/battery.ts` dosyasında aşağıdaki veri yapısını birebir uygulayacaktır:

```typescript
export type BatteryModuleType = 'CALIBRATION' | 'SART' | 'PVT_B' | 'TASK_SWITCH';

export interface RawTrialRecord {
  id?: number;
  sessionId: string;
  module: BatteryModuleType;
  trialIndex: number;
  isCalibration: boolean;
  stimulusValue: string;           // Ör: "3", "7", "PVT_COUNTER"
  stimulusFontSizePx?: number;     // SART için: 48 | 60 | 72 | 88 | 104
  trialCondition:
    | 'WARMUP'
    | 'SART_GO'
    | 'SART_NOGO'
    | 'PVT_STANDARD'
    | 'SWITCH_REPEAT_CONGRUENT'
    | 'SWITCH_REPEAT_INCONGRUENT'
    | 'SWITCH_CHANGE_CONGRUENT'
    | 'SWITCH_CHANGE_INCONGRUENT';
  activeRule?: 'MAGNITUDE' | 'PARITY';
  expectedResponse: 'TAP' | 'WITHHOLD' | 'LEFT' | 'RIGHT';
  actualResponse: 'TAP' | 'NONE' | 'LEFT' | 'RIGHT' | 'FALSE_START';
  isCorrect: boolean;
  tOnsetPerfMs: number;            // requestAnimationFrame VSync damgası
  tTouchPerfMs: number | null;     // pointerdown normalize edilmiş damgası
  rtMs: number | null;             // tTouchPerfMs - tOnsetPerfMs
  isiMs?: number;                  // PVT-B bekleme süresi
  isAnticipatory: boolean;         // rtMs !== null && rtMs < 100
  isMicroLapse: boolean;           // PVT-B için rtMs !== null && rtMs > 355
  isOutlierTimeout: boolean;       // rtMs === null veya > 1500
  displayRefreshHz: number;
}

export interface ProspectiveMemoryResult {
  encodingDurationMs: number;
  gateOnsetPerfMs: number;
  firstTapTarget: 'SEAL' | 'DECOY' | 'TIMEOUT';
  selfCorrectedToSeal: boolean;
  decisionLatencyMs: number;
  status: 'PASS_DIRECT' | 'PASS_HESITANT' | 'FAIL_SELF_CORRECTED' | 'FAIL_DECOY' | 'FAIL_TIMEOUT';
  score: number;                   // 0 - 100
}
```
